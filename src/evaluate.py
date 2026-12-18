"""Model evaluation, confusion matrix plotting, fit diagnosis, and noise robustness checks."""

import csv
import json
from pathlib import Path
from typing import Dict, List, Optional

import cv2
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)

from src.config import (
    CLASS_NAMES,
    DEFAULT_SPOILED_THRESHOLD,
    IMAGE_SIZE,
    PROCESSED_DIR,
    RANDOM_SEED,
    set_global_seed,
)
from src.preprocessing import load_and_preprocess_image
from src.train_family_c_cnn import (
    TomatoCNNPredictor,
    compute_average_error_cost,
    predict_with_spoilage_threshold,
)


def compute_classification_metrics(
    y_true: np.ndarray,
    probabilities: np.ndarray,
    spoiled_threshold: float = DEFAULT_SPOILED_THRESHOLD,
) -> Dict:
    """Compute full multi-class classification, ROC-AUC, and agricultural error cost metrics."""
    y_pred_std = np.argmax(probabilities, axis=1)
    y_pred_cost = predict_with_spoilage_threshold(probabilities, spoiled_threshold=spoiled_threshold)

    try:
        roc_auc = float(
            roc_auc_score(
                y_true,
                probabilities,
                multi_class="ovr",
                average="macro",
                labels=list(range(len(CLASS_NAMES))),
            )
        )
    except ValueError:
        roc_auc = 0.0

    per_class_f1 = f1_score(
        y_true,
        y_pred_std,
        labels=list(range(len(CLASS_NAMES))),
        average=None,
        zero_division=0,
    )

    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred_std)), 4),
        "macro_precision": round(float(precision_score(y_true, y_pred_std, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_true, y_pred_std, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred_std, average="macro", zero_division=0)), 4),
        "macro_roc_auc": round(roc_auc, 4),
        "per_class_f1": {CLASS_NAMES[i]: round(float(per_class_f1[i]), 4) for i in range(len(CLASS_NAMES))},
        "standard_error_cost": compute_average_error_cost(y_true, y_pred_std),
        "cost_aware_macro_f1": round(float(f1_score(y_true, y_pred_cost, average="macro", zero_division=0)), 4),
        "cost_aware_error_cost": compute_average_error_cost(y_true, y_pred_cost),
        "confusion_matrix": confusion_matrix(
            y_true,
            y_pred_std,
            labels=list(range(len(CLASS_NAMES))),
        ).tolist(),
    }


def diagnose_fit_status(train_f1: float, val_f1: float) -> str:
    """Classify training behavior into underfitting, good generalization, or overfitting."""
    gap = train_f1 - val_f1
    if train_f1 < 0.65 and val_f1 < 0.65:
        return f"Underfitting detected (Train F1={train_f1:.3f}, Val F1={val_f1:.3f}): increase capacity or epochs."
    if gap > 0.12:
        return f"Overfitting detected (Train-Val gap={gap:.3f}): increase dropout, weight decay, or augmentation."
    return f"Good generalization (Train F1={train_f1:.3f}, Val F1={val_f1:.3f}, gap={gap:.3f})."


def plot_confusion_matrix_figure(
    cm: List[List[int]],
    title: str,
    save_path: Path,
) -> None:
    """Save a formatted 4x4 confusion matrix figure for notebooks and the final report."""
    mat = np.array(cm, dtype=np.int64)
    fig, ax = plt.subplots(figsize=(5.8, 5.0))
    im = ax.imshow(mat, cmap="Blues")

    labels = [c.capitalize() for c in CLASS_NAMES]
    ax.set_xticks(range(len(labels)))
    ax.set_yticks(range(len(labels)))
    ax.set_xticklabels(labels)
    ax.set_yticklabels(labels)
    ax.set_xlabel("Predicted Category")
    ax.set_ylabel("True Category")
    ax.set_title(title)

    thresh = mat.max() / 2.0 if mat.size > 0 else 0.0
    for i in range(mat.shape[0]):
        for j in range(mat.shape[1]):
            color = "white" if mat[i, j] > thresh else "black"
            ax.text(j, i, str(mat[i, j]), ha="center", va="center", color=color, fontweight="bold")

    plt.colorbar(im, ax=ax)
    plt.tight_layout()
    save_path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(save_path, dpi=150)
    plt.close(fig)


def _apply_perturbation(rgb: np.ndarray, mode: str, rng: np.random.Generator) -> np.ndarray:
    """Simulate real farm camera noise, motion blur, or leaf occlusion cutout on an RGB image."""
    if mode == "gaussian_noise":
        noisy = rgb.astype(np.float32) + rng.normal(0.0, 20.0, size=rgb.shape)
        return np.clip(noisy, 0, 255).astype(np.uint8)
    if mode == "motion_blur":
        return cv2.GaussianBlur(rgb, (7, 7), 1.8)
    if mode == "leaf_occlusion_25pct":
        occluded = rgb.copy()
        h, w = occluded.shape[:2]
        box_h, box_w = h // 2, w // 2
        y0 = int(rng.integers(0, max(1, h - box_h)))
        x0 = int(rng.integers(0, max(1, w - box_w)))
        # Fill patch with dark leaf-like green shade to simulate missing fruit pixels
        occluded[y0 : y0 + box_h, x0 : x0 + box_w] = (40, 85, 42)
        return occluded
    return rgb


def evaluate_noise_and_occlusion_robustness(
    predictor: TomatoCNNPredictor,
    test_split_csv: Optional[Path] = None,
) -> Dict[str, Dict[str, float]]:
    """Test Family C CNN robustness under clean, noisy, blurred, and partially occluded inputs."""
    set_global_seed(RANDOM_SEED)
    rng = np.random.default_rng(RANDOM_SEED)
    csv_path = test_split_csv or (PROCESSED_DIR / "test_split.csv")

    if not csv_path.exists():
        raise FileNotFoundError(f"Test split manifest not found: {csv_path}")

    with open(csv_path, "r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    clean_imgs = [load_and_preprocess_image(Path(r["image_path"]), target_size=IMAGE_SIZE) for r in rows]
    y_true = np.array([int(r["class_idx"]) for r in rows], dtype=np.int64)

    conditions = ["clean", "gaussian_noise", "motion_blur", "leaf_occlusion_25pct"]
    report: Dict[str, Dict[str, float]] = {}

    for cond in conditions:
        perturbed = [_apply_perturbation(img, cond, rng) for img in clean_imgs]
        preds = predictor.predict_crops(perturbed)
        probs = np.array([[p["probabilities"][c] for c in CLASS_NAMES] for p in preds], dtype=np.float64)
        metrics = compute_classification_metrics(y_true, probs)
        report[cond] = {
            "accuracy": metrics["accuracy"],
            "macro_f1": metrics["macro_f1"],
            "cost_aware_error_cost": metrics["cost_aware_error_cost"],
        }

    with open(PROCESSED_DIR / "family_c_robustness_report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    return report

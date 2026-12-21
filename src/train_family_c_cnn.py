"""Family C (CIT-24-01-0089): Baseline CNN, Tuned Deep CNN, Cost-Aware Threshold, and Grad-CAM."""

import argparse
import csv
import json
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

from src.config import (
    CLASS_NAMES,
    DEFAULT_SPOILED_THRESHOLD,
    IMAGE_SIZE,
    MODELS_DIR,
    PROCESSED_DIR,
    RANDOM_SEED,
    ensure_directories,
    set_global_seed,
)
from src.preprocessing import run_preprocessing_pipeline

# ImageNet channel normalization constants used for standard RGB tensors
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

# Asymmetric agricultural error cost matrix: rows = true class, cols = predicted class
# Order: [unripe (0), ripe (1), overripe (2), spoiled (3)]
# Missing spoiled fruit (predicting ripe when spoiled) carries the highest penalty (5.0).
AGRICULTURAL_COST_MATRIX = np.array(
    [
        [0.0, 2.5, 3.0, 1.5],  # True unripe: premature harvest if predicted ripe
        [1.5, 0.0, 1.0, 2.0],  # True ripe: lost revenue if rejected as spoiled
        [2.5, 2.0, 0.0, 1.0],  # True overripe: shelf-life decay risk if mixed with ripe
        [3.0, 5.0, 3.5, 0.0],  # True spoiled: severe crate contamination if predicted ripe
    ],
    dtype=np.float64,
)


def get_compute_device() -> torch.device:
    """Select NVIDIA CUDA GPU automatically when available, otherwise use CPU."""
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def build_transforms(is_train: bool = False) -> transforms.Compose:
    """Create image transforms with outdoor lighting and angle augmentations on training only."""
    if is_train:
        return transforms.Compose(
            [
                transforms.Resize(IMAGE_SIZE),
                transforms.RandomHorizontalFlip(p=0.5),
                transforms.RandomVerticalFlip(p=0.2),
                transforms.RandomRotation(degrees=15),
                transforms.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.15, hue=0.03),
                transforms.ToTensor(),
                transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
            ]
        )
    return transforms.Compose(
        [
            transforms.Resize(IMAGE_SIZE),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )


class TomatoSplitDataset(Dataset):
    """PyTorch Dataset reading split manifest CSV files produced by preprocessing.py."""

    def __init__(self, split_csv: Path, transform: Optional[transforms.Compose] = None) -> None:
        with open(split_csv, "r", encoding="utf-8") as f:
            self.rows = list(csv.DictReader(f))
        self.transform = transform or build_transforms(is_train=False)

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, int, str]:
        row = self.rows[idx]
        img_path = row["image_path"]
        label = int(row["class_idx"])
        with Image.open(img_path) as img:
            rgb = img.convert("RGB")
        tensor = self.transform(rgb)
        return tensor, label, img_path


class BaselineTomatoCNN(nn.Module):
    """Simple 3-block custom CNN baseline for Week 11 progress check and model comparison."""

    def __init__(self, num_classes: int = len(CLASS_NAMES), dropout: float = 0.3) -> None:
        super().__init__()
        self.block1 = nn.Sequential(
            nn.Conv2d(3, 32, kernel_size=3, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=2),
        )
        self.block2 = nn.Sequential(
            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=2),
        )
        self.block3 = nn.Sequential(
            nn.Conv2d(64, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=2),
        )
        self.pool = nn.AdaptiveAvgPool2d((1, 1))
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Dropout(p=dropout),
            nn.Linear(128, 64),
            nn.ReLU(inplace=True),
            nn.Linear(64, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.block1(x)
        x = self.block2(x)
        x = self.block3(x)
        x = self.pool(x)
        return self.classifier(x)


def build_cnn_model(
    arch: str = "mobilenet_v3",
    num_classes: int = len(CLASS_NAMES),
    dropout: float = 0.3,
    pretrained: bool = True,
) -> nn.Module:
    """Construct either the baseline custom CNN or a transfer-learning CNN."""
    arch_clean = arch.strip().lower()
    if arch_clean == "baseline":
        return BaselineTomatoCNN(num_classes=num_classes, dropout=dropout)

    if arch_clean == "resnet18":
        weights = models.ResNet18_Weights.DEFAULT if pretrained else None
        try:
            net = models.resnet18(weights=weights)
        except Exception:
            net = models.resnet18(weights=None)
        in_features = net.fc.in_features
        net.fc = nn.Sequential(nn.Dropout(p=dropout), nn.Linear(in_features, num_classes))
        return net

    # Default tuned architecture: fast, lightweight MobileNetV3-Small suitable for real-time video
    weights = models.MobileNet_V3_Small_Weights.DEFAULT if pretrained else None
    try:
        net = models.mobilenet_v3_small(weights=weights)
    except Exception:
        net = models.mobilenet_v3_small(weights=None)
    in_features = net.classifier[-1].in_features
    net.classifier[-1] = nn.Linear(in_features, num_classes)
    return net


def get_target_conv_layer(model: nn.Module, arch: str) -> nn.Module:
    """Return the last convolutional block used for Grad-CAM visual explanations."""
    arch_clean = arch.strip().lower()
    if arch_clean == "baseline":
        return model.block3[0]
    if arch_clean == "resnet18":
        return model.layer4[-1]
    return model.features[-1]


def predict_with_spoilage_threshold(
    probabilities: np.ndarray,
    spoiled_threshold: float = DEFAULT_SPOILED_THRESHOLD,
) -> np.ndarray:
    """Apply cost-sensitive rule: flag fruit as spoiled early when P(spoiled) >= threshold."""
    spoiled_idx = CLASS_NAMES.index("spoiled")
    preds = np.argmax(probabilities, axis=1)
    high_spoil_risk = probabilities[:, spoiled_idx] >= spoiled_threshold
    preds[high_spoil_risk] = spoiled_idx
    return preds


def compute_average_error_cost(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Compute mean agricultural misclassification cost per inspected tomato."""
    if len(y_true) == 0:
        return 0.0
    costs = [AGRICULTURAL_COST_MATRIX[int(t), int(p)] for t, p in zip(y_true, y_pred)]
    return round(float(np.mean(costs)), 4)


def _load_class_weight_tensor(device: torch.device) -> torch.Tensor:
    """Load training class weights from preprocessing summary to counter class imbalance."""
    summary_file = PROCESSED_DIR / "preprocessing_summary.json"
    if not summary_file.exists():
        run_preprocessing_pipeline()
    with open(summary_file, "r", encoding="utf-8") as f:
        data = json.load(f)
    weights_map = data.get("training_class_weights", {})
    weights = [float(weights_map.get(name, 1.0)) for name in CLASS_NAMES]
    return torch.tensor(weights, dtype=torch.float32, device=device)


def evaluate_cnn(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
    spoiled_threshold: float = DEFAULT_SPOILED_THRESHOLD,
) -> Dict:
    """Evaluate CNN loss, probabilities, standard metrics, and cost-aware metrics."""
    model.eval()
    total_loss = 0.0
    all_probs: List[np.ndarray] = []
    all_labels: List[int] = []

    with torch.no_grad():
        for images, labels, _ in loader:
            images = images.to(device)
            labels_dev = labels.to(device)
            logits = model(images)
            loss = criterion(logits, labels_dev)
            total_loss += float(loss.item()) * images.size(0)

            probs = torch.softmax(logits, dim=1).cpu().numpy()
            all_probs.append(probs)
            all_labels.extend(labels.numpy().tolist())

    n_samples = max(len(all_labels), 1)
    y_true = np.array(all_labels, dtype=np.int64)
    prob_matrix = np.vstack(all_probs) if all_probs else np.zeros((0, len(CLASS_NAMES)))

    y_pred_std = np.argmax(prob_matrix, axis=1)
    y_pred_cost = predict_with_spoilage_threshold(prob_matrix, spoiled_threshold=spoiled_threshold)

    return {
        "loss": round(total_loss / n_samples, 4),
        "accuracy": round(float(accuracy_score(y_true, y_pred_std)), 4),
        "macro_precision": round(float(precision_score(y_true, y_pred_std, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_true, y_pred_std, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred_std, average="macro", zero_division=0)), 4),
        "standard_error_cost": compute_average_error_cost(y_true, y_pred_std),
        "cost_aware_macro_f1": round(float(f1_score(y_true, y_pred_cost, average="macro", zero_division=0)), 4),
        "cost_aware_error_cost": compute_average_error_cost(y_true, y_pred_cost),
        "confusion_matrix": confusion_matrix(y_true, y_pred_std, labels=list(range(len(CLASS_NAMES)))).tolist(),
        "classification_report": classification_report(
            y_true,
            y_pred_std,
            labels=list(range(len(CLASS_NAMES))),
            target_names=CLASS_NAMES,
            zero_division=0,
            output_dict=True,
        ),
    }


def _save_learning_curves(history: List[Dict], out_path: Path, title_prefix: str) -> None:
    """Plot training vs validation loss and Macro-F1 curves for over/underfitting diagnosis."""
    epochs = [row["epoch"] for row in history]
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2))

    axes[0].plot(epochs, [r["train_loss"] for r in history], marker="o", label="Train Loss")
    axes[0].plot(epochs, [r["val_loss"] for r in history], marker="s", label="Val Loss")
    axes[0].set_title(f"{title_prefix} - Loss Curve")
    axes[0].set_xlabel("Epoch")
    axes[0].set_ylabel("Cross-Entropy Loss")
    axes[0].grid(True, alpha=0.3)
    axes[0].legend()

    axes[1].plot(epochs, [r["train_f1"] for r in history], marker="o", label="Train Macro-F1")
    axes[1].plot(epochs, [r["val_f1"] for r in history], marker="s", label="Val Macro-F1")
    axes[1].set_title(f"{title_prefix} - Macro-F1 Curve")
    axes[1].set_xlabel("Epoch")
    axes[1].set_ylabel("Macro F1-Score")
    axes[1].set_ylim(0.0, 1.05)
    axes[1].grid(True, alpha=0.3)
    axes[1].legend()

    plt.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    plt.savefig(out_path, dpi=150)
    plt.close(fig)


def train_cnn_pipeline(
    arch: str = "mobilenet_v3",
    epochs: int = 12,
    batch_size: int = 16,
    lr: float = 1e-3,
    weight_decay: float = 1e-4,
    dropout: float = 0.3,
    patience: int = 5,
    pretrained: bool = True,
) -> Dict:
    """Train, validate, early-stop, and test a Family C CNN model."""
    ensure_directories()
    set_global_seed(RANDOM_SEED)
    if not (PROCESSED_DIR / "train_split.csv").exists():
        run_preprocessing_pipeline()

    device = get_compute_device()
    train_ds = TomatoSplitDataset(PROCESSED_DIR / "train_split.csv", transform=build_transforms(is_train=True))
    val_ds = TomatoSplitDataset(PROCESSED_DIR / "val_split.csv", transform=build_transforms(is_train=False))
    test_ds = TomatoSplitDataset(PROCESSED_DIR / "test_split.csv", transform=build_transforms(is_train=False))

    eff_batch = min(batch_size, max(2, len(train_ds)))
    train_loader = DataLoader(train_ds, batch_size=eff_batch, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=eff_batch, shuffle=False, num_workers=0)
    test_loader = DataLoader(test_ds, batch_size=eff_batch, shuffle=False, num_workers=0)

    model = build_cnn_model(arch=arch, dropout=dropout, pretrained=pretrained).to(device)
    class_weights = _load_class_weight_tensor(device)
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(epochs, 1))

    best_val_f1 = -1.0
    best_state = None
    epochs_no_improve = 0
    history: List[Dict] = []
    start_time = time.time()

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        train_preds: List[int] = []
        train_targets: List[int] = []

        for images, labels, _ in train_loader:
            images = images.to(device)
            labels_dev = labels.to(device)

            optimizer.zero_grad()
            logits = model(images)
            loss = criterion(logits, labels_dev)
            loss.backward()
            optimizer.step()

            running_loss += float(loss.item()) * images.size(0)
            preds = torch.argmax(logits, dim=1).cpu().numpy().tolist()
            train_preds.extend(preds)
            train_targets.extend(labels.numpy().tolist())

        scheduler.step()
        train_loss = running_loss / max(len(train_ds), 1)
        train_f1 = float(f1_score(train_targets, train_preds, average="macro", zero_division=0))
        val_metrics = evaluate_cnn(model, val_loader, criterion, device)

        history.append(
            {
                "epoch": epoch,
                "train_loss": round(train_loss, 4),
                "train_f1": round(train_f1, 4),
                "val_loss": val_metrics["loss"],
                "val_f1": val_metrics["macro_f1"],
                "val_acc": val_metrics["accuracy"],
            }
        )

        if val_metrics["macro_f1"] >= best_val_f1:
            best_val_f1 = val_metrics["macro_f1"]
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}
            epochs_no_improve = 0
        else:
            epochs_no_improve += 1
            if epochs_no_improve >= patience:
                break

    train_seconds = round(time.time() - start_time, 2)
    if best_state is not None:
        model.load_state_dict(best_state)

    # Save checkpoint in models/ (excluded from Git via .gitignore)
    ckpt_name = "family_c_baseline_cnn.pt" if arch == "baseline" else "family_c_best_cnn.pt"
    ckpt_path = MODELS_DIR / ckpt_name
    torch.save(
        {
            "arch": arch,
            "class_names": CLASS_NAMES,
            "image_size": IMAGE_SIZE,
            "dropout": dropout,
            "state_dict": model.state_dict(),
        },
        ckpt_path,
    )
    if arch != "baseline":
        # Keep family_c_best_cnn.pt always updated as the active Stage 2 classifier
        pass
    elif not (MODELS_DIR / "family_c_best_cnn.pt").exists():
        torch.save(
            {
                "arch": arch,
                "class_names": CLASS_NAMES,
                "image_size": IMAGE_SIZE,
                "dropout": dropout,
                "state_dict": model.state_dict(),
            },
            MODELS_DIR / "family_c_best_cnn.pt",
        )

    final_val = evaluate_cnn(model, val_loader, criterion, device)
    final_test = evaluate_cnn(model, test_loader, criterion, device)

    _save_learning_curves(
        history,
        PROCESSED_DIR / f"family_c_{arch}_learning_curves.png",
        title_prefix=f"Family C ({arch})",
    )

    result_summary = {
        "member_id": "CIT-24-01-0089",
        "architecture": arch,
        "device_used": str(device),
        "epochs_trained": len(history),
        "training_time_sec": train_seconds,
        "hyperparameters": {
            "batch_size": eff_batch,
            "learning_rate": lr,
            "weight_decay": weight_decay,
            "dropout": dropout,
            "pretrained": pretrained,
        },
        "validation_metrics": final_val,
        "test_metrics": final_test,
        "history": history,
        "checkpoint_path": str(ckpt_path),
    }

    with open(PROCESSED_DIR / f"family_c_{arch}_metrics.json", "w", encoding="utf-8") as f:
        json.dump(result_summary, f, indent=2)

    return result_summary


def generate_gradcam_overlay(
    model: nn.Module,
    arch: str,
    rgb_image: np.ndarray,
    device: Optional[torch.device] = None,
    target_class: Optional[int] = None,
) -> Tuple[np.ndarray, int, np.ndarray]:
    """Generate a Grad-CAM heatmap overlay highlighting regions driving the CNN prediction."""
    dev = device or get_compute_device()
    model.eval()
    target_layer = get_target_conv_layer(model, arch)

    activations: List[torch.Tensor] = []
    gradients: List[torch.Tensor] = []

    def forward_hook(_module, _inp, output):
        activations.append(output.detach())

    def backward_hook(_module, _grad_in, grad_out):
        gradients.append(grad_out[0].detach())

    h_fwd = target_layer.register_forward_hook(forward_hook)
    h_bwd = target_layer.register_full_backward_hook(backward_hook)

    try:
        resized_rgb = cv2.resize(rgb_image, IMAGE_SIZE, interpolation=cv2.INTER_AREA)
        pil_img = Image.fromarray(resized_rgb)
        tensor = build_transforms(is_train=False)(pil_img).unsqueeze(0).to(dev)

        model.zero_grad()
        logits = model(tensor)
        probs = torch.softmax(logits, dim=1)[0].detach().cpu().numpy()
        cls_idx = int(np.argmax(probs)) if target_class is None else int(target_class)

        score = logits[0, cls_idx]
        score.backward()

        act = activations[0][0]       # [C, H, W]
        grad = gradients[0][0]        # [C, H, W]
        weights = torch.mean(grad, dim=(1, 2), keepdim=True)
        cam = torch.relu(torch.sum(weights * act, dim=0)).cpu().numpy()

        cam -= float(np.min(cam))
        cam_max = float(np.max(cam))
        if cam_max > 1e-8:
            cam /= cam_max

        cam_resized = cv2.resize(cam, IMAGE_SIZE, interpolation=cv2.INTER_LINEAR)
        heatmap_bgr = cv2.applyColorMap(np.uint8(255 * cam_resized), cv2.COLORMAP_JET)
        heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)
        overlay = cv2.addWeighted(resized_rgb, 0.58, heatmap_rgb, 0.42, 0)
        return overlay, cls_idx, probs
    finally:
        h_fwd.remove()
        h_bwd.remove()


class TomatoCNNPredictor:
    """Fast batched CNN inference helper used by the 2-stage video tracker and web app."""

    def __init__(self, checkpoint_path: Optional[Path] = None) -> None:
        self.device = get_compute_device()
        ckpt = checkpoint_path or (MODELS_DIR / "family_c_best_cnn.pt")
        if not ckpt.exists():
            train_cnn_pipeline(arch="mobilenet_v3", epochs=8, pretrained=False)

        payload = torch.load(ckpt, map_location=self.device, weights_only=True)
        self.arch = payload.get("arch", "mobilenet_v3")
        dropout = float(payload.get("dropout", 0.3))
        self.model = build_cnn_model(arch=self.arch, dropout=dropout, pretrained=False).to(self.device)
        self.model.load_state_dict(payload["state_dict"])
        self.model.eval()
        self.transform = build_transforms(is_train=False)

    def predict_crops(
        self,
        rgb_crops: List[np.ndarray],
        spoiled_threshold: float = DEFAULT_SPOILED_THRESHOLD,
    ) -> List[Dict]:
        """Classify a batch of cropped RGB tomato regions into the 4 ripeness/quality classes."""
        if not rgb_crops:
            return []

        tensors = [self.transform(Image.fromarray(crop)) for crop in rgb_crops]
        batch = torch.stack(tensors, dim=0).to(self.device)

        with torch.no_grad():
            logits = self.model(batch)
            probs = torch.softmax(logits, dim=1).cpu().numpy()

        pred_indices = predict_with_spoilage_threshold(probs, spoiled_threshold=spoiled_threshold)
        results: List[Dict] = []
        for idx, cls_id in enumerate(pred_indices):
            prob_vec = probs[idx]
            results.append(
                {
                    "class_idx": int(cls_id),
                    "class_name": CLASS_NAMES[int(cls_id)],
                    "confidence": round(float(prob_vec[int(cls_id)]), 4),
                    "probabilities": {
                        CLASS_NAMES[i]: round(float(prob_vec[i]), 4) for i in range(len(CLASS_NAMES))
                    },
                }
            )
        return results

    def explain_crop(self, rgb_crop: np.ndarray) -> Tuple[np.ndarray, Dict]:
        """Return Grad-CAM heatmap overlay and prediction metadata for a single tomato image."""
        overlay, cls_idx, probs = generate_gradcam_overlay(
            model=self.model,
            arch=self.arch,
            rgb_image=rgb_crop,
            device=self.device,
        )
        info = {
            "class_idx": cls_idx,
            "class_name": CLASS_NAMES[cls_idx],
            "confidence": round(float(probs[cls_idx]), 4),
            "probabilities": {CLASS_NAMES[i]: round(float(probs[i]), 4) for i in range(len(CLASS_NAMES))},
        }
        return overlay, info


def main() -> None:
    """CLI entrypoint to train baseline or tuned Family C CNN models."""
    parser = argparse.ArgumentParser(description="Train Family C Tomato Ripeness CNN.")
    parser.add_argument(
        "--arch",
        type=str,
        default="mobilenet_v3",
        choices=["baseline", "mobilenet_v3", "resnet18"],
        help="CNN architecture to train.",
    )
    parser.add_argument("--epochs", type=int, default=12, help="Maximum training epochs.")
    parser.add_argument("--batch-size", type=int, default=16, help="Mini-batch size.")
    parser.add_argument("--lr", type=float, default=1e-3, help="Initial AdamW learning rate.")
    parser.add_argument("--no-pretrained", action="store_true", help="Train without ImageNet weights.")
    args = parser.parse_args()

    summary = train_cnn_pipeline(
        arch=args.arch,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        pretrained=not args.no_pretrained,
    )
    print(f"Trained Family C ({summary['architecture']}) on {summary['device_used']} "
          f"in {summary['training_time_sec']}s")
    print(f"Validation Macro-F1: {summary['validation_metrics']['macro_f1']:.4f} | "
          f"Test Macro-F1: {summary['test_metrics']['macro_f1']:.4f}")
    print(f"Standard Test Cost: {summary['test_metrics']['standard_error_cost']:.4f} | "
          f"Cost-Aware Test Cost: {summary['test_metrics']['cost_aware_error_cost']:.4f}")


if __name__ == "__main__":
    main()

"""YOLOv8 tomato detector training and fruit counting evaluation (mAP@0.5, MAE, RMSE)."""

import argparse
import json
import shutil
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import torch
from ultralytics import YOLO

from src.config import (
    MODELS_DIR,
    PROCESSED_DIR,
    RANDOM_SEED,
    RAW_DETECTION_DIR,
    VALID_IMAGE_EXTENSIONS,
    ensure_directories,
    set_global_seed,
)


def train_yolo_tomato_detector(
    data_yaml: Path,
    base_weights: str = "yolov8n.pt",
    epochs: int = 40,
    imgsz: int = 640,
    batch_size: int = 16,
) -> Path:
    """Fine-tune YOLOv8 on annotated farm and harvested tomato bounding boxes."""
    ensure_directories()
    set_global_seed(RANDOM_SEED)

    if not data_yaml.exists():
        raise FileNotFoundError(f"YOLO dataset configuration not found: {data_yaml}")

    device = 0 if torch.cuda.is_available() else "cpu"
    model = YOLO(base_weights)

    results = model.train(
        data=str(data_yaml),
        epochs=epochs,
        imgsz=imgsz,
        batch=batch_size,
        device=device,
        seed=RANDOM_SEED,
        patience=10,
        project=str(PROCESSED_DIR / "yolo_runs"),
        name="tomato_detector",
        exist_ok=True,
        verbose=True,
    )

    best_weights = Path(results.save_dir) / "weights" / "best.pt"
    target_path = MODELS_DIR / "yolo_tomato_best.pt"
    if best_weights.exists():
        shutil.copy2(best_weights, target_path)
    return target_path


def evaluate_yolo_and_counting(
    weights_path: Path,
    data_yaml: Path,
    conf_threshold: float = 0.45,
) -> Dict:
    """Evaluate YOLOv8 detection mAP@0.5 and per-image tomato counting MAE and RMSE."""
    if not weights_path.exists():
        raise FileNotFoundError(f"Trained YOLO weights not found: {weights_path}")
    if not data_yaml.exists():
        raise FileNotFoundError(f"YOLO data.yaml not found: {data_yaml}")

    model = YOLO(str(weights_path))
    val_metrics = model.val(data=str(data_yaml), split="test", conf=conf_threshold, verbose=False)

    map50 = float(val_metrics.box.map50)
    map50_95 = float(val_metrics.box.map)

    # Compute per-image fruit counting MAE and RMSE on the test split
    test_images_dir = data_yaml.parent / "test" / "images"
    test_labels_dir = data_yaml.parent / "test" / "labels"
    true_counts: List[int] = []
    pred_counts: List[int] = []

    if test_images_dir.exists() and test_labels_dir.exists():
        for img_path in sorted(test_images_dir.iterdir()):
            if img_path.suffix.lower() not in VALID_IMAGE_EXTENSIONS:
                continue
            lbl_path = test_labels_dir / f"{img_path.stem}.txt"
            if lbl_path.exists():
                with open(lbl_path, "r", encoding="utf-8") as f:
                    gt_count = sum(1 for line in f if line.strip())
            else:
                gt_count = 0

            preds = model.predict(str(img_path), conf=conf_threshold, verbose=False)
            det_count = int(len(preds[0].boxes)) if preds else 0

            true_counts.append(gt_count)
            pred_counts.append(det_count)

    if true_counts:
        errors = np.array(pred_counts, dtype=np.float64) - np.array(true_counts, dtype=np.float64)
        mae = float(np.mean(np.abs(errors)))
        rmse = float(np.sqrt(np.mean(errors ** 2)))
    else:
        mae = 0.0
        rmse = 0.0

    summary = {
        "weights_path": str(weights_path),
        "conf_threshold": conf_threshold,
        "mAP50": round(map50, 4),
        "mAP50_95": round(map50_95, 4),
        "test_images_evaluated": len(true_counts),
        "counting_MAE": round(mae, 4),
        "counting_RMSE": round(rmse, 4),
    }

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    with open(PROCESSED_DIR / "yolo_counting_metrics.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    return summary


def main() -> None:
    """CLI entrypoint for YOLOv8 training and fruit counting evaluation."""
    parser = argparse.ArgumentParser(description="Train and evaluate YOLOv8 tomato detector.")
    parser.add_argument(
        "--data-yaml",
        type=str,
        default=str(RAW_DETECTION_DIR / "data.yaml"),
        help="Path to YOLO data.yaml exported from Roboflow.",
    )
    parser.add_argument("--base-weights", type=str, default="yolov8n.pt", help="Pretrained YOLO backbone.")
    parser.add_argument("--epochs", type=int, default=40, help="Training epochs.")
    parser.add_argument("--imgsz", type=int, default=640, help="Input image resolution.")
    parser.add_argument("--batch-size", type=int, default=16, help="Mini-batch size.")
    parser.add_argument("--eval-only", action="store_true", help="Run mAP and counting evaluation only.")
    args = parser.parse_args()

    yaml_path = Path(args.data_yaml)
    best_pt = MODELS_DIR / "yolo_tomato_best.pt"

    if not args.eval_only:
        best_pt = train_yolo_tomato_detector(
            data_yaml=yaml_path,
            base_weights=args.base_weights,
            epochs=args.epochs,
            imgsz=args.imgsz,
            batch_size=args.batch_size,
        )
        print(f"Saved trained YOLOv8 tomato weights to: {best_pt}")

    metrics = evaluate_yolo_and_counting(weights_path=best_pt, data_yaml=yaml_path)
    print("YOLOv8 Detection & Counting Evaluation:", json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()

"""Data audit, duplicate removal, outlier detection, and stratified splitting."""

import argparse
import csv
import hashlib
import json
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.utils.class_weight import compute_class_weight

from src.config import (
    CLASS_NAMES,
    CLASS_TO_IDX,
    IMAGE_SIZE,
    PROCESSED_DIR,
    RANDOM_SEED,
    TEST_RATIO,
    TRAIN_RATIO,
    VAL_RATIO,
    VALID_IMAGE_EXTENSIONS,
    ensure_directories,
    get_active_classification_dir,
    set_global_seed,
)


def compute_file_md5(file_path: Path) -> str:
    """Compute MD5 hash of raw bytes to catch exact duplicate files."""
    hasher = hashlib.md5()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def compute_average_hash(gray_img: np.ndarray, hash_size: int = 8) -> str:
    """Compute 64-bit perceptual average hash to catch identical resized images."""
    small = cv2.resize(gray_img, (hash_size, hash_size), interpolation=cv2.INTER_AREA)
    mean_val = float(np.mean(small))
    bits = (small >= mean_val).astype(np.uint8).flatten()
    bit_string = "".join(str(int(b)) for b in bits)
    return f"{int(bit_string, 2):016x}"


def flag_iqr_outliers(values: np.ndarray, multiplier: float = 1.5) -> Tuple[np.ndarray, float, float]:
    """Identify statistical outliers using the 1.5 * IQR rule without dropping valid rows."""
    if len(values) == 0:
        return np.zeros(0, dtype=bool), 0.0, 0.0
    q1 = float(np.percentile(values, 25))
    q3 = float(np.percentile(values, 75))
    iqr = q3 - q1
    lower = q1 - multiplier * iqr
    upper = q3 + multiplier * iqr
    is_outlier = (values < lower) | (values > upper)
    return is_outlier, lower, upper


def load_and_preprocess_image(
    image_path: Path,
    target_size: Tuple[int, int] = IMAGE_SIZE,
    normalize: bool = False,
) -> np.ndarray:
    """Read an image in RGB format, resize uniformly, and optionally scale pixels to [0, 1]."""
    bgr = cv2.imread(str(image_path))
    if bgr is None:
        raise ValueError(f"Unreadable or corrupted image: {image_path}")
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    resized = cv2.resize(rgb, target_size, interpolation=cv2.INTER_AREA)
    if normalize:
        return resized.astype(np.float32) / 255.0
    return resized


def audit_dataset(dataset_dir: Optional[Path] = None) -> Tuple[List[Dict], Dict]:
    """Scan class folders, remove corrupted or duplicate files, and flag visual outliers."""
    source_dir = dataset_dir or get_active_classification_dir()
    valid_records: List[Dict] = []
    corrupted_files: List[str] = []
    unlabeled_folders: List[str] = []
    exact_duplicates = 0

    seen_md5 = set()

    for class_folder in sorted(source_dir.iterdir()):
        if not class_folder.is_dir():
            continue
        class_name = class_folder.name.strip().lower()
        if class_name not in CLASS_TO_IDX:
            unlabeled_folders.append(class_folder.name)
            continue

        class_idx = CLASS_TO_IDX[class_name]
        for file_path in sorted(class_folder.rglob("*")):
            if not file_path.is_file() or file_path.suffix.lower() not in VALID_IMAGE_EXTENSIONS:
                continue

            # Drop empty or unreadable image files
            if file_path.stat().st_size == 0:
                corrupted_files.append(str(file_path))
                continue

            bgr = cv2.imread(str(file_path))
            if bgr is None or bgr.shape[0] < 16 or bgr.shape[1] < 16:
                corrupted_files.append(str(file_path))
                continue

            # Prevent duplicate images from leaking across train and test sets
            file_md5 = compute_file_md5(file_path)
            if file_md5 in seen_md5:
                exact_duplicates += 1
                continue
            seen_md5.add(file_md5)

            gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
            height, width = bgr.shape[:2]
            brightness = float(np.mean(gray))
            contrast = float(np.std(gray))
            blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
            ahash = compute_average_hash(gray)

            valid_records.append(
                {
                    "image_path": str(file_path.resolve()),
                    "relative_path": str(file_path.relative_to(source_dir.parent.parent)),
                    "class_name": class_name,
                    "class_idx": class_idx,
                    "width": width,
                    "height": height,
                    "aspect_ratio": round(width / max(height, 1), 4),
                    "brightness": round(brightness, 3),
                    "contrast": round(contrast, 3),
                    "blur_score": round(blur_score, 3),
                    "md5": file_md5,
                    "ahash": ahash,
                }
            )

    if not valid_records:
        raise RuntimeError(f"No valid tomato images found inside {source_dir}")

    # Flag brightness and sharpness outliers without discarding usable agricultural images
    brightness_arr = np.array([r["brightness"] for r in valid_records], dtype=np.float64)
    blur_arr = np.array([r["blur_score"] for r in valid_records], dtype=np.float64)
    b_outliers, b_low, b_high = flag_iqr_outliers(brightness_arr)
    s_outliers, s_low, s_high = flag_iqr_outliers(blur_arr)

    for idx, rec in enumerate(valid_records):
        rec["is_brightness_outlier"] = int(b_outliers[idx])
        rec["is_blur_outlier"] = int(s_outliers[idx])

    class_counts = {
        name: sum(1 for r in valid_records if r["class_name"] == name) for name in CLASS_NAMES
    }

    audit_summary = {
        "source_directory": str(source_dir),
        "total_valid_images": len(valid_records),
        "corrupted_or_invalid_dropped": len(corrupted_files),
        "exact_duplicates_dropped": exact_duplicates,
        "skipped_unrecognized_folders": unlabeled_folders,
        "brightness_outliers_flagged": int(np.sum(b_outliers)),
        "brightness_iqr_bounds": [round(b_low, 2), round(b_high, 2)],
        "blur_outliers_flagged": int(np.sum(s_outliers)),
        "blur_iqr_bounds": [round(s_low, 2), round(s_high, 2)],
        "class_distribution": class_counts,
    }
    return valid_records, audit_summary


def create_stratified_splits(
    records: List[Dict],
    seed: int = RANDOM_SEED,
) -> Tuple[List[Dict], List[Dict], List[Dict]]:
    """Split audited records into 70% train, 15% validation, and 15% test without leakage."""
    set_global_seed(seed)
    labels = np.array([r["class_idx"] for r in records], dtype=np.int64)
    indices = np.arange(len(records))

    temp_ratio = VAL_RATIO + TEST_RATIO
    train_idx, temp_idx = train_test_split(
        indices,
        test_size=temp_ratio,
        stratify=labels,
        random_state=seed,
    )

    temp_labels = labels[temp_idx]
    relative_test_ratio = TEST_RATIO / temp_ratio
    val_idx, test_idx = train_test_split(
        temp_idx,
        test_size=relative_test_ratio,
        stratify=temp_labels,
        random_state=seed,
    )

    train_records = [{**records[i], "split": "train"} for i in sorted(train_idx)]
    val_records = [{**records[i], "split": "val"} for i in sorted(val_idx)]
    test_records = [{**records[i], "split": "test"} for i in sorted(test_idx)]
    return train_records, val_records, test_records


def compute_training_class_weights(train_records: List[Dict]) -> Dict[str, float]:
    """Compute balanced class weights strictly from training labels to handle class imbalance."""
    y_train = np.array([r["class_idx"] for r in train_records], dtype=np.int64)
    present_classes = np.unique(y_train)
    weights = compute_class_weight(class_weight="balanced", classes=present_classes, y=y_train)
    weight_map = {CLASS_NAMES[int(cls_id)]: round(float(w), 4) for cls_id, w in zip(present_classes, weights)}
    for name in CLASS_NAMES:
        weight_map.setdefault(name, 1.0)
    return weight_map


def _write_csv(file_path: Path, rows: List[Dict]) -> None:
    """Save a list of record dictionaries to a UTF-8 CSV file."""
    if not rows:
        return
    file_path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = list(rows[0].keys())
    with open(file_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def run_preprocessing_pipeline(dataset_dir: Optional[Path] = None) -> Dict:
    """Execute full data audit, duplicate check, stratified split, and manifest export."""
    ensure_directories()
    records, audit_summary = audit_dataset(dataset_dir=dataset_dir)
    train_rows, val_rows, test_rows = create_stratified_splits(records)
    class_weights = compute_training_class_weights(train_rows)

    all_rows = train_rows + val_rows + test_rows
    _write_csv(PROCESSED_DIR / "audit_report.csv", records)
    _write_csv(PROCESSED_DIR / "train_split.csv", train_rows)
    _write_csv(PROCESSED_DIR / "val_split.csv", val_rows)
    _write_csv(PROCESSED_DIR / "test_split.csv", test_rows)
    _write_csv(PROCESSED_DIR / "all_splits.csv", all_rows)

    split_summary = {
        **audit_summary,
        "random_seed": RANDOM_SEED,
        "split_counts": {
            "train": len(train_rows),
            "val": len(val_rows),
            "test": len(test_rows),
        },
        "split_class_counts": {
            "train": {c: sum(1 for r in train_rows if r["class_name"] == c) for c in CLASS_NAMES},
            "val": {c: sum(1 for r in val_rows if r["class_name"] == c) for c in CLASS_NAMES},
            "test": {c: sum(1 for r in test_rows if r["class_name"] == c) for c in CLASS_NAMES},
        },
        "training_class_weights": class_weights,
    }

    summary_path = PROCESSED_DIR / "preprocessing_summary.json"
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(split_summary, f, indent=2)

    return split_summary


def main() -> None:
    """Run preprocessing from the command line and print audit results."""
    parser = argparse.ArgumentParser(description="Run TomatoVision data audit and stratified split.")
    parser.add_argument(
        "--data-dir",
        type=str,
        default=None,
        help="Optional custom classification folder path (defaults to raw dataset or samples).",
    )
    args = parser.parse_args()

    target_dir = Path(args.data_dir) if args.data_dir else None
    summary = run_preprocessing_pipeline(dataset_dir=target_dir)

    print("Preprocessing completed successfully.")
    print(f"Source directory: {summary['source_directory']}")
    print(f"Total valid images: {summary['total_valid_images']}")
    print(f"Corrupted dropped: {summary['corrupted_or_invalid_dropped']}")
    print(f"Exact duplicates dropped: {summary['exact_duplicates_dropped']}")
    print(f"Split sizes -> Train: {summary['split_counts']['train']}, "
          f"Val: {summary['split_counts']['val']}, Test: {summary['split_counts']['test']}")
    print(f"Training class weights: {summary['training_class_weights']}")


if __name__ == "__main__":
    main()

"""Dataset downloader, YOLO bounding-box cropper, and sample image generator."""

import argparse
import os
import shutil
from pathlib import Path
from typing import Dict, List, Optional

import cv2
import numpy as np
import yaml

from src.config import (
    CLASS_NAMES,
    IMAGE_SIZE,
    LABEL_ALIASES,
    RANDOM_SEED,
    RAW_CLASSIFICATION_DIR,
    RAW_DETECTION_DIR,
    SAMPLES_DIR,
    VALID_IMAGE_EXTENSIONS,
    ensure_directories,
    set_global_seed,
)


def normalize_label(raw_label: str) -> Optional[str]:
    """Map raw folder or YOLO class names to one of the four standard categories."""
    cleaned = raw_label.strip().lower().replace(" ", "-")
    if cleaned in LABEL_ALIASES:
        return LABEL_ALIASES[cleaned]
    for key, target in LABEL_ALIASES.items():
        if key in cleaned:
            return target
    return None


def download_from_roboflow(
    api_key: str,
    workspace: str,
    project: str,
    version: int,
    export_format: str = "yolov8",
    target_dir: Optional[Path] = None,
) -> Path:
    """Download an annotated tomato dataset from Roboflow using environment credentials."""
    from roboflow import Roboflow

    dest = target_dir or RAW_DETECTION_DIR
    dest.mkdir(parents=True, exist_ok=True)

    rf = Roboflow(api_key=api_key)
    rf_project = rf.workspace(workspace).project(project)
    dataset = rf_project.version(version).download(export_format, location=str(dest))
    print(f"Downloaded Roboflow dataset to: {dataset.location}")
    return Path(dataset.location)


def organize_classification_folders(source_dir: Path, output_dir: Optional[Path] = None) -> Dict[str, int]:
    """Copy single-tomato images from arbitrary class folders into standard class folders."""
    dest_root = output_dir or RAW_CLASSIFICATION_DIR
    counts = {name: 0 for name in CLASS_NAMES}

    for class_name in CLASS_NAMES:
        (dest_root / class_name).mkdir(parents=True, exist_ok=True)

    for folder in sorted(source_dir.iterdir()):
        if not folder.is_dir():
            continue
        mapped_class = normalize_label(folder.name)
        if mapped_class is None:
            print(f"Skipping unrecognized folder: {folder.name}")
            continue

        for img_path in sorted(folder.rglob("*")):
            if img_path.is_file() and img_path.suffix.lower() in VALID_IMAGE_EXTENSIONS:
                out_name = f"{folder.name}_{counts[mapped_class]:05d}{img_path.suffix.lower()}"
                shutil.copy2(img_path, dest_root / mapped_class / out_name)
                counts[mapped_class] += 1

    return counts


def extract_crops_from_yolo_dataset(
    yolo_root: Path,
    output_dir: Optional[Path] = None,
    min_box_pixels: int = 24,
) -> Dict[str, int]:
    """Crop single-tomato images from YOLO bounding boxes so all 3 ML families share one dataset."""
    data_yaml = yolo_root / "data.yaml"
    if not data_yaml.exists():
        raise FileNotFoundError(f"Could not find data.yaml inside {yolo_root}")

    with open(data_yaml, "r", encoding="utf-8") as f:
        meta = yaml.safe_load(f)

    raw_names = meta.get("names", [])
    if isinstance(raw_names, dict):
        idx_to_raw = {int(k): str(v) for k, v in raw_names.items()}
    else:
        idx_to_raw = {idx: str(v) for idx, v in enumerate(raw_names)}

    dest_root = output_dir or RAW_CLASSIFICATION_DIR
    for class_name in CLASS_NAMES:
        (dest_root / class_name).mkdir(parents=True, exist_ok=True)

    counts = {name: 0 for name in CLASS_NAMES}

    for split_name in ["train", "valid", "val", "test"]:
        images_dir = yolo_root / split_name / "images"
        labels_dir = yolo_root / split_name / "labels"
        if not images_dir.exists() or not labels_dir.exists():
            continue

        for img_path in sorted(images_dir.iterdir()):
            if img_path.suffix.lower() not in VALID_IMAGE_EXTENSIONS:
                continue
            label_path = labels_dir / f"{img_path.stem}.txt"
            if not label_path.exists():
                continue

            image = cv2.imread(str(img_path))
            if image is None:
                continue
            height, width = image.shape[:2]

            with open(label_path, "r", encoding="utf-8") as lf:
                lines = [line.strip() for line in lf if line.strip()]

            for box_idx, line in enumerate(lines):
                parts = line.split()
                if len(parts) < 5:
                    continue
                cls_id = int(float(parts[0]))
                raw_cls_name = idx_to_raw.get(cls_id, "")
                mapped_class = normalize_label(raw_cls_name)
                if mapped_class is None:
                    continue

                x_center, y_center, box_w, box_h = map(float, parts[1:5])
                x1 = max(0, int((x_center - box_w / 2.0) * width))
                y1 = max(0, int((y_center - box_h / 2.0) * height))
                x2 = min(width, int((x_center + box_w / 2.0) * width))
                y2 = min(height, int((y_center + box_h / 2.0) * height))

                if (x2 - x1) < min_box_pixels or (y2 - y1) < min_box_pixels:
                    continue

                crop = image[y1:y2, x1:x2]
                out_file = dest_root / mapped_class / f"{split_name}_{img_path.stem}_{box_idx:02d}.jpg"
                cv2.imwrite(str(out_file), crop)
                counts[mapped_class] += 1

    return counts


def _draw_synthetic_tomato(class_name: str, rng: np.random.Generator) -> np.ndarray:
    """Render a small synthetic tomato image with realistic color, gloss, wrinkle, or rot traits."""
    h, w = IMAGE_SIZE
    # Neutral soil/leaf-tinted background with slight random variation
    bg_color = rng.integers(35, 75, size=3, dtype=np.uint8)
    canvas = np.full((h, w, 3), bg_color, dtype=np.uint8)
    noise = rng.normal(0, 6, size=(h, w, 3)).astype(np.int16)
    canvas = np.clip(canvas.astype(np.int16) + noise, 0, 255).astype(np.uint8)

    cx = int(w // 2 + rng.integers(-10, 11))
    cy = int(h // 2 + rng.integers(-10, 11))
    rx = int(rng.integers(62, 78))
    ry = int(rng.integers(58, 76))

    # Choose base BGR color by ripeness stage
    if class_name == "unripe":
        base_bgr = (int(rng.integers(45, 75)), int(rng.integers(150, 195)), int(rng.integers(55, 95)))
    elif class_name == "ripe":
        base_bgr = (int(rng.integers(25, 50)), int(rng.integers(40, 75)), int(rng.integers(195, 240)))
    elif class_name == "overripe":
        base_bgr = (int(rng.integers(20, 40)), int(rng.integers(20, 45)), int(rng.integers(115, 150)))
    else:
        # Spoiled can occur on either green or red fruit (Defect Priority Rule)
        is_green_base = bool(rng.integers(0, 2))
        if is_green_base:
            base_bgr = (50, 145, 75)
        else:
            base_bgr = (30, 45, 175)

    cv2.ellipse(canvas, (cx, cy), (rx, ry), 0, 0, 360, base_bgr, -1)

    # Add smooth shading across the spherical surface
    yy, xx = np.ogrid[:h, :w]
    mask = (((xx - cx) / max(rx, 1)) ** 2 + ((yy - cy) / max(ry, 1)) ** 2) <= 1.0
    dist = np.sqrt(((xx - (cx - rx * 0.25)) / max(rx, 1)) ** 2 + ((yy - (cy - ry * 0.25)) / max(ry, 1)) ** 2)
    shade = np.clip(1.18 - 0.38 * dist, 0.68, 1.18)
    for c in range(3):
        channel = canvas[:, :, c].astype(np.float32)
        channel[mask] = np.clip(channel[mask] * shade[mask], 0, 255)
        canvas[:, :, c] = channel.astype(np.uint8)

    # Add glossy highlight for firm unripe and ripe tomatoes
    if class_name in {"unripe", "ripe"}:
        hx = int(cx - rx * 0.32)
        hy = int(cy - ry * 0.32)
        cv2.ellipse(canvas, (hx, hy), (14, 8), -30, 0, 360, (235, 245, 250), -1)
        canvas = cv2.GaussianBlur(canvas, (3, 3), 0)

    # Add surface wrinkles and slight cracks for overripe tomatoes
    if class_name == "overripe":
        for _ in range(int(rng.integers(7, 12))):
            wx1 = int(cx + rng.integers(-rx // 2, rx // 2))
            wy1 = int(cy + rng.integers(-ry // 2, ry // 2))
            wx2 = wx1 + int(rng.integers(-22, 23))
            wy2 = wy1 + int(rng.integers(-18, 19))
            cv2.line(canvas, (wx1, wy1), (wx2, wy2), (18, 18, 85), 2)

    # Add necrotic dark rot lesions and mold spots for spoiled tomatoes
    if class_name == "spoiled":
        for _ in range(int(rng.integers(3, 6))):
            lx = int(cx + rng.integers(-rx // 2, rx // 2))
            ly = int(cy + rng.integers(-ry // 2, ry // 2))
            lr = int(rng.integers(12, 24))
            cv2.circle(canvas, (lx, ly), lr, (18, 22, 28), -1)
            cv2.circle(canvas, (lx + 4, ly - 3), max(4, lr // 2), (185, 195, 190), -1)

    # Draw small green calyx stem at top
    cv2.circle(canvas, (cx, cy - ry + 6), 6, (35, 110, 45), -1)
    return canvas


def generate_sample_images(samples_per_class: int = 8) -> Dict[str, int]:
    """Create a small committed sample set in data/samples/ for offline pipeline testing."""
    set_global_seed(RANDOM_SEED)
    rng = np.random.default_rng(RANDOM_SEED)
    counts: Dict[str, int] = {}

    for class_name in CLASS_NAMES:
        class_dir = SAMPLES_DIR / class_name
        class_dir.mkdir(parents=True, exist_ok=True)
        for idx in range(samples_per_class):
            img = _draw_synthetic_tomato(class_name, rng)
            out_path = class_dir / f"sample_{class_name}_{idx + 1:02d}.jpg"
            cv2.imwrite(str(out_path), img, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
        counts[class_name] = samples_per_class

    return counts


def parse_args() -> argparse.Namespace:
    """Parse command-line options for dataset preparation."""
    parser = argparse.ArgumentParser(description="Prepare TomatoVision datasets.")
    parser.add_argument(
        "--create-samples",
        action="store_true",
        help="Generate small synthetic sample images in data/samples/ for pipeline checks.",
    )
    parser.add_argument(
        "--samples-per-class",
        type=int,
        default=8,
        help="Number of sample images per class when --create-samples is used.",
    )
    parser.add_argument(
        "--from-folders",
        type=str,
        default=None,
        help="Path to an existing folder-grouped single-tomato dataset to import.",
    )
    parser.add_argument(
        "--from-yolo",
        type=str,
        default=None,
        help="Path to an exported YOLO bounding-box dataset folder containing data.yaml.",
    )
    parser.add_argument(
        "--roboflow",
        action="store_true",
        help="Download dataset from Roboflow using ROBOFLOW_API_KEY environment variables.",
    )
    return parser.parse_args()


def main() -> None:
    """Run requested dataset import or sample generation workflow."""
    ensure_directories()
    args = parse_args()

    if args.create_samples:
        counts = generate_sample_images(samples_per_class=args.samples_per_class)
        print("Generated sample images in data/samples/:")
        for cls_name, count in counts.items():
            print(f"  {cls_name}: {count}")

    if args.from_folders:
        counts = organize_classification_folders(Path(args.from_folders))
        print("Imported classification folders into data/raw/classification/:")
        for cls_name, count in counts.items():
            print(f"  {cls_name}: {count}")

    if args.from_yolo:
        counts = extract_crops_from_yolo_dataset(Path(args.from_yolo))
        print("Extracted bounding-box crops into data/raw/classification/:")
        for cls_name, count in counts.items():
            print(f"  {cls_name}: {count}")

    if args.roboflow:
        api_key = os.environ.get("ROBOFLOW_API_KEY", "").strip()
        workspace = os.environ.get("ROBOFLOW_WORKSPACE", "").strip()
        project = os.environ.get("ROBOFLOW_PROJECT", "").strip()
        version = int(os.environ.get("ROBOFLOW_VERSION", "1"))
        if not api_key or not workspace or not project:
            raise ValueError(
                "Set ROBOFLOW_API_KEY, ROBOFLOW_WORKSPACE, and ROBOFLOW_PROJECT environment variables first."
            )
        downloaded_path = download_from_roboflow(api_key, workspace, project, version)
        if (downloaded_path / "data.yaml").exists():
            counts = extract_crops_from_yolo_dataset(downloaded_path)
            print("Extracted single-tomato crops from Roboflow YOLO export:", counts)


if __name__ == "__main__":
    main()

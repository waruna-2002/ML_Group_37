"""Domain visual feature extraction (color, GLCM/LBP texture, defects, and gradients)."""

import csv
import json
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
from scipy.stats import skew

from src.config import IMAGE_SIZE, PROCESSED_DIR, ensure_directories
from src.preprocessing import load_and_preprocess_image, run_preprocessing_pipeline


def _create_fruit_focus_mask(height: int, width: int) -> np.ndarray:
    """Create a central elliptical mask so fruit surface pixels outweigh corner background."""
    yy, xx = np.ogrid[:height, :width]
    cx, cy = width / 2.0, height / 2.0
    rx, ry = width * 0.38, height * 0.38
    mask = (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2) <= 1.0
    return mask


def _channel_stats(values: np.ndarray, prefix: str) -> Dict[str, float]:
    """Compute mean, standard deviation, and skewness for one color channel."""
    flat = values.astype(np.float64).ravel()
    mean_val = float(np.mean(flat))
    std_val = float(np.std(flat))
    if std_val < 1e-8:
        skew_val = 0.0
    else:
        skew_val = float(skew(flat, bias=False))
        if not np.isfinite(skew_val):
            skew_val = 0.0
    return {
        f"{prefix}_mean": round(mean_val, 5),
        f"{prefix}_std": round(std_val, 5),
        f"{prefix}_skew": round(skew_val, 5),
    }


def _compute_glcm_features(gray_img: np.ndarray, levels: int = 16) -> Dict[str, float]:
    """Compute Gray-Level Co-occurrence Matrix texture statistics across 0 and 90 degrees."""
    quantized = np.clip((gray_img.astype(np.int32) * levels) // 256, 0, levels - 1)

    # Accumulate horizontal and vertical neighbor pairs symmetrically
    glcm = np.zeros((levels, levels), dtype=np.float64)
    p_h1, p_h2 = quantized[:, :-1].ravel(), quantized[:, 1:].ravel()
    p_v1, p_v2 = quantized[:-1, :].ravel(), quantized[1:, :].ravel()

    np.add.at(glcm, (p_h1, p_h2), 1.0)
    np.add.at(glcm, (p_h2, p_h1), 1.0)
    np.add.at(glcm, (p_v1, p_v2), 1.0)
    np.add.at(glcm, (p_v2, p_v1), 1.0)

    total = float(np.sum(glcm))
    if total > 0:
        glcm /= total

    ii, jj = np.indices((levels, levels), dtype=np.float64)
    diff = np.abs(ii - jj)

    contrast = float(np.sum(glcm * (diff ** 2)))
    dissimilarity = float(np.sum(glcm * diff))
    homogeneity = float(np.sum(glcm / (1.0 + diff ** 2)))
    energy = float(np.sqrt(np.sum(glcm ** 2)))
    entropy = float(-np.sum(glcm * np.log2(glcm + 1e-12)))

    mu_i = float(np.sum(ii * glcm))
    mu_j = float(np.sum(jj * glcm))
    sigma_i = float(np.sqrt(np.sum(((ii - mu_i) ** 2) * glcm)))
    sigma_j = float(np.sqrt(np.sum(((jj - mu_j) ** 2) * glcm)))
    if sigma_i * sigma_j > 1e-8:
        correlation = float(np.sum((ii - mu_i) * (jj - mu_j) * glcm) / (sigma_i * sigma_j))
    else:
        correlation = 0.0

    return {
        "glcm_contrast": round(contrast, 5),
        "glcm_dissimilarity": round(dissimilarity, 5),
        "glcm_homogeneity": round(homogeneity, 5),
        "glcm_energy": round(energy, 5),
        "glcm_correlation": round(correlation, 5),
        "glcm_entropy": round(entropy, 5),
    }


def _compute_lbp_histogram(gray_img: np.ndarray, bins: int = 16) -> Dict[str, float]:
    """Compute an 8-neighbor Local Binary Pattern histogram to capture wrinkles and rot spots."""
    g = gray_img.astype(np.int16)
    center = g[1:-1, 1:-1]

    neighbors = [
        g[:-2, :-2],
        g[:-2, 1:-1],
        g[:-2, 2:],
        g[1:-1, 2:],
        g[2:, 2:],
        g[2:, 1:-1],
        g[2:, :-2],
        g[1:-1, :-2],
    ]

    lbp_code = np.zeros_like(center, dtype=np.uint8)
    for bit_idx, neighbor in enumerate(neighbors):
        lbp_code |= ((neighbor >= center).astype(np.uint8) << bit_idx)

    hist, _ = np.histogram(lbp_code.ravel(), bins=bins, range=(0, 256))
    hist = hist.astype(np.float64)
    hist /= max(float(np.sum(hist)), 1.0)
    return {f"lbp_bin_{idx:02d}": round(float(val), 5) for idx, val in enumerate(hist)}


def _compute_defect_and_gradient_features(
    rgb_img: np.ndarray,
    hsv_img: np.ndarray,
    gray_img: np.ndarray,
    mask: np.ndarray,
) -> Dict[str, float]:
    """Extract surface defect ratios, skin glossiness, crack edge density, and gradient bins."""
    s_chan = hsv_img[:, :, 1][mask]
    v_chan = hsv_img[:, :, 2][mask]
    n_pixels = max(float(np.sum(mask)), 1.0)

    # Dark necrotic spots indicate rot in spoiled tomatoes
    dark_lesion_ratio = float(np.sum(v_chan < 45)) / n_pixels

    # Desaturated bright-grey patches inside fruit indicate white/grey fungal mold
    mold_patch_ratio = float(np.sum((s_chan < 38) & (v_chan >= 135) & (v_chan <= 215))) / n_pixels

    # Very bright low-saturation highlights measure skin gloss (high in ripe, low in overripe)
    specular_gloss_ratio = float(np.sum((v_chan > 225) & (s_chan < 55))) / n_pixels

    # Edge density and Laplacian variance capture wrinkling and skin cracks
    edges = cv2.Canny(gray_img, 60, 140)
    canny_edge_density = float(np.sum(edges[mask] > 0)) / n_pixels
    lap_roughness = float(cv2.Laplacian(gray_img, cv2.CV_64F)[mask].var())

    # Oriented gradient histogram (compact 8-bin HOG style features)
    gx = cv2.Sobel(gray_img, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray_img, cv2.CV_32F, 0, 1, ksize=3)
    mag, angle = cv2.cartToPolar(gx, gy, angleInDegrees=True)
    angle_180 = np.mod(angle[mask], 180.0)
    mag_masked = mag[mask]

    hog_hist, _ = np.histogram(angle_180, bins=8, range=(0.0, 180.0), weights=mag_masked)
    hog_total = float(np.sum(hog_hist)) + 1e-8
    hog_norm = hog_hist / hog_total

    features = {
        "dark_lesion_ratio": round(dark_lesion_ratio, 5),
        "mold_patch_ratio": round(mold_patch_ratio, 5),
        "specular_gloss_ratio": round(specular_gloss_ratio, 5),
        "canny_edge_density": round(canny_edge_density, 5),
        "laplacian_roughness": round(lap_roughness, 5),
        "sobel_grad_mean": round(float(np.mean(mag_masked)), 5),
        "sobel_grad_std": round(float(np.std(mag_masked)), 5),
    }
    for idx, val in enumerate(hog_norm):
        features[f"hog_bin_{idx:02d}"] = round(float(val), 5)
    return features


def extract_features_from_rgb(rgb_img: np.ndarray) -> Dict[str, float]:
    """Extract all 67 domain color, texture, defect, and gradient features from an RGB tomato image."""
    if rgb_img.shape[:2] != IMAGE_SIZE:
        rgb_img = cv2.resize(rgb_img, IMAGE_SIZE, interpolation=cv2.INTER_AREA)

    hsv_img = cv2.cvtColor(rgb_img, cv2.COLOR_RGB2HSV)
    lab_img = cv2.cvtColor(rgb_img, cv2.COLOR_RGB2LAB)
    gray_img = cv2.cvtColor(rgb_img, cv2.COLOR_RGB2GRAY)
    mask = _create_fruit_focus_mask(rgb_img.shape[0], rgb_img.shape[1])

    feats: Dict[str, float] = {}

    # 1. Color space statistics inside fruit region (RGB, HSV, CIELAB)
    for idx, name in enumerate(["rgb_r", "rgb_g", "rgb_b"]):
        feats.update(_channel_stats(rgb_img[:, :, idx][mask], name))
    for idx, name in enumerate(["hsv_h", "hsv_s", "hsv_v"]):
        feats.update(_channel_stats(hsv_img[:, :, idx][mask], name))
    for idx, name in enumerate(["lab_l", "lab_a", "lab_b"]):
        feats.update(_channel_stats(lab_img[:, :, idx][mask], name))

    # Agricultural color maturity indices
    r_mean = feats["rgb_r_mean"]
    g_mean = feats["rgb_g_mean"]
    lab_a_centered = feats["lab_a_mean"] - 128.0
    lab_b_centered = abs(feats["lab_b_mean"] - 128.0)

    feats["red_green_ratio"] = round(r_mean / (g_mean + 1.0), 5)
    feats["ripeness_color_index"] = round((r_mean - g_mean) / (r_mean + g_mean + 1.0), 5)
    feats["lab_redness_ratio"] = round(lab_a_centered / (lab_b_centered + 1.0), 5)

    # 2. GLCM and LBP surface texture features
    feats.update(_compute_glcm_features(gray_img))
    feats.update(_compute_lbp_histogram(gray_img))

    # 3. Defect, gloss, crack, and gradient features
    feats.update(_compute_defect_and_gradient_features(rgb_img, hsv_img, gray_img, mask))
    return feats


def _read_split_csv(csv_path: Path) -> List[Dict]:
    """Read a split manifest CSV file generated by preprocessing.py."""
    with open(csv_path, "r", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def _write_feature_csv(csv_path: Path, rows: List[Dict]) -> None:
    """Write extracted feature dictionaries to disk."""
    if not rows:
        return
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def extract_dataset_features() -> Tuple[List[str], Dict[str, int]]:
    """Run feature extraction across train, validation, and test splits."""
    ensure_directories()
    if not (PROCESSED_DIR / "train_split.csv").exists():
        run_preprocessing_pipeline()

    feature_names: List[str] = []
    split_row_counts: Dict[str, int] = {}

    for split_name in ["train", "val", "test"]:
        split_rows = _read_split_csv(PROCESSED_DIR / f"{split_name}_split.csv")
        extracted_rows: List[Dict] = []

        for row in split_rows:
            img_rgb = load_and_preprocess_image(Path(row["image_path"]), target_size=IMAGE_SIZE, normalize=False)
            feat_dict = extract_features_from_rgb(img_rgb)
            if not feature_names:
                feature_names = list(feat_dict.keys())

            record = {
                "image_path": row["image_path"],
                "class_name": row["class_name"],
                "class_idx": int(row["class_idx"]),
                "split": split_name,
                **feat_dict,
            }
            extracted_rows.append(record)

        _write_feature_csv(PROCESSED_DIR / f"{split_name}_features.csv", extracted_rows)
        split_row_counts[split_name] = len(extracted_rows)

    with open(PROCESSED_DIR / "feature_names.json", "w", encoding="utf-8") as f:
        json.dump(feature_names, f, indent=2)

    return feature_names, split_row_counts


def main() -> None:
    """Extract and save domain visual features for all data splits."""
    feature_names, counts = extract_dataset_features()
    print(f"Extracted {len(feature_names)} domain features per image.")
    print(f"Saved feature tables -> Train: {counts['train']}, Val: {counts['val']}, Test: {counts['test']}")


if __name__ == "__main__":
    main()

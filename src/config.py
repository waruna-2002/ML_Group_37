"""Central configuration and random seed utilities for TomatoVision (ML_Group_37)."""

import os
import random
from pathlib import Path
import numpy as np

# Fixed random seed for reproducible data splits and model training
RANDOM_SEED = 42

# Base project directories
PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
SAMPLES_DIR = DATA_DIR / "samples"
RAW_DIR = DATA_DIR / "raw"
RAW_CLASSIFICATION_DIR = RAW_DIR / "classification"
RAW_DETECTION_DIR = RAW_DIR / "detection"
PROCESSED_DIR = DATA_DIR / "processed"
MODELS_DIR = PROJECT_ROOT / "models"
REPORTS_DIR = PROJECT_ROOT / "reports"
SCREENSHOTS_DIR = PROJECT_ROOT / "screenshots"
VIDEOS_DIR = PROJECT_ROOT / "videos"

# Target tomato ripeness and quality categories in fixed index order
CLASS_NAMES = ["unripe", "ripe", "overripe", "spoiled"]
CLASS_TO_IDX = {name: idx for idx, name in enumerate(CLASS_NAMES)}
IDX_TO_CLASS = {idx: name for idx, name in enumerate(CLASS_NAMES)}

# Common label aliases used when importing public Roboflow or Kaggle datasets
LABEL_ALIASES = {
    "unripe": "unripe",
    "green": "unripe",
    "immature": "unripe",
    "half-ripe": "unripe",
    "semi-ripe": "unripe",
    "ripe": "ripe",
    "fresh": "ripe",
    "good": "ripe",
    "red": "ripe",
    "fully-ripe": "ripe",
    "overripe": "overripe",
    "over-ripe": "overripe",
    "over_ripe": "overripe",
    "old": "overripe",
    "spoiled": "spoiled",
    "spoil": "spoiled",
    "rotten": "spoiled",
    "damaged": "spoiled",
    "diseased": "spoiled",
    "bad": "spoiled",
    "reject": "spoiled",
}

# BGR colors used by OpenCV when drawing bounding boxes on photos and videos
CLASS_COLORS_BGR = {
    "unripe": (60, 180, 75),     # Green
    "ripe": (40, 90, 235),       # Bright red-orange
    "overripe": (0, 165, 255),   # Amber-orange
    "spoiled": (130, 40, 160),   # Dark purple-magenta
}

# Standard image dimensions and stratified split ratios (70% train, 15% val, 15% test)
IMAGE_SIZE = (224, 224)
TRAIN_RATIO = 0.70
VAL_RATIO = 0.15
TEST_RATIO = 0.15

# Default cost-sensitive threshold for flagging spoiled fruit early
DEFAULT_SPOILED_THRESHOLD = 0.35

# Allowed image file extensions during dataset scanning
VALID_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def ensure_directories() -> None:
    """Create required local output folders if they do not exist yet."""
    for folder in [
        SAMPLES_DIR,
        RAW_CLASSIFICATION_DIR,
        RAW_DETECTION_DIR,
        PROCESSED_DIR,
        MODELS_DIR,
        REPORTS_DIR,
        SCREENSHOTS_DIR,
        VIDEOS_DIR,
    ]:
        folder.mkdir(parents=True, exist_ok=True)


def get_active_classification_dir() -> Path:
    """Return raw dataset folder if populated, otherwise fall back to small samples."""
    if RAW_CLASSIFICATION_DIR.exists():
        has_images = any(
            p.suffix.lower() in VALID_IMAGE_EXTENSIONS
            for p in RAW_CLASSIFICATION_DIR.rglob("*")
            if p.is_file()
        )
        if has_images:
            return RAW_CLASSIFICATION_DIR
    return SAMPLES_DIR


def set_global_seed(seed: int = RANDOM_SEED) -> None:
    """Fix random seeds across Python, NumPy, and PyTorch for reproducible runs."""
    os.environ["PYTHONHASHSEED"] = str(seed)
    random.seed(seed)
    np.random.seed(seed)
    try:
        import torch

        torch.manual_seed(seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(seed)
            torch.backends.cudnn.deterministic = True
            torch.backends.cudnn.benchmark = False
    except ImportError:
        pass

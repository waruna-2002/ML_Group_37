"""2-stage YOLOv8 + ByteTrack + CNN tomato counting and 4-class grading engine."""

import base64
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

from src.config import (
    CLASS_COLORS_BGR,
    CLASS_NAMES,
    DEFAULT_SPOILED_THRESHOLD,
    MODELS_DIR,
)
from src.download_dataset import normalize_label
from src.train_family_c_cnn import TomatoCNNPredictor, predict_with_spoilage_threshold


def _heuristic_color_defect_probs(rgb_crop: np.ndarray) -> np.ndarray:
    """Fallback visual probability estimate used ONLY before real trained weights exist."""
    hsv = cv2.cvtColor(rgb_crop, cv2.COLOR_RGB2HSV)
    gray = cv2.cvtColor(rgb_crop, cv2.COLOR_RGB2GRAY)

    h_chan = hsv[:, :, 0].astype(np.float32)
    s_chan = hsv[:, :, 1].astype(np.float32)
    v_chan = hsv[:, :, 2].astype(np.float32)
    n_px = max(float(rgb_crop.shape[0] * rgb_crop.shape[1]), 1.0)

    dark_ratio = float(np.sum(v_chan < 45)) / n_px
    mold_ratio = float(np.sum((s_chan < 38) & (v_chan > 135) & (v_chan < 215))) / n_px
    green_ratio = float(np.sum((h_chan >= 28) & (h_chan <= 92) & (s_chan > 40))) / n_px
    red_ratio = float(np.sum(((h_chan <= 15) | (h_chan >= 165)) & (s_chan > 45))) / n_px
    edges = cv2.Canny(gray, 60, 140)
    edge_ratio = float(np.sum(edges > 0)) / n_px
    mean_v = float(np.mean(v_chan))

    p_spoiled = min(0.92, (dark_ratio * 3.8) + (mold_ratio * 2.5))
    p_unripe = max(0.02, green_ratio * (1.0 - p_spoiled))
    if mean_v < 118 or edge_ratio > 0.085:
        p_overripe = max(0.05, red_ratio * 0.72 * (1.0 - p_spoiled))
        p_ripe = max(0.05, red_ratio * 0.35 * (1.0 - p_spoiled))
    else:
        p_ripe = max(0.05, red_ratio * 0.80 * (1.0 - p_spoiled))
        p_overripe = max(0.03, red_ratio * 0.22 * (1.0 - p_spoiled))

    vec = np.array([p_unripe, p_ripe, p_overripe, max(0.02, p_spoiled)], dtype=np.float64)
    return vec / np.sum(vec)


def _contour_tomato_proposals(bgr_frame: np.ndarray, min_area: int = 900) -> List[Tuple[int, int, int, int, float]]:
    """Fallback contour detector for green/red fruit shapes if custom YOLO weights are not trained yet."""
    hsv = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2HSV)
    # Red/orange mask + green fruit mask
    mask_red1 = cv2.inRange(hsv, (0, 55, 35), (20, 255, 255))
    mask_red2 = cv2.inRange(hsv, (160, 55, 35), (180, 255, 255))
    mask_green = cv2.inRange(hsv, (28, 50, 35), (90, 255, 255))
    combined = cv2.bitwise_or(cv2.bitwise_or(mask_red1, mask_red2), mask_green)

    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    cleaned = cv2.morphologyEx(combined, cv2.MORPH_OPEN, kernel)
    cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_CLOSE, kernel)

    contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    boxes: List[Tuple[int, int, int, int, float]] = []
    h_img, w_img = bgr_frame.shape[:2]

    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area < min_area or area > (h_img * w_img * 0.85):
            continue
        perimeter = max(cv2.arcLength(cnt, True), 1.0)
        circularity = 4.0 * np.pi * area / (perimeter ** 2)
        if circularity < 0.25:
            continue
        x, y, w, h = cv2.boundingRect(cnt)
        aspect = w / max(h, 1)
        if 0.45 <= aspect <= 2.1:
            boxes.append((x, y, x + w, y + h, min(0.95, 0.50 + circularity * 0.4)))
    return boxes


def _encode_crop_thumb_b64(rgb_crop: np.ndarray, size: int = 88) -> str:
    """Resize an RGB tomato crop into a compact square base64 JPEG thumbnail for the UI strip."""
    if rgb_crop.size == 0:
        return ""
    thumb_rgb = cv2.resize(rgb_crop, (size, size), interpolation=cv2.INTER_AREA)
    thumb_bgr = cv2.cvtColor(thumb_rgb, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".jpg", thumb_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
    return base64.b64encode(buf.tobytes()).decode("ascii") if ok else ""


@dataclass
class TrackedTomato:
    """Stores multi-frame probability votes and crop thumbnail for one unique tracked tomato ID."""

    track_id: int
    frames_seen: int = 0
    prob_sum: np.ndarray = field(default_factory=lambda: np.zeros(len(CLASS_NAMES), dtype=np.float64))
    last_bbox: Tuple[int, int, int, int] = (0, 0, 0, 0)
    counted: bool = False
    best_area: int = 0
    thumb_jpeg: str = ""

    def update(
        self,
        weighted_probs: np.ndarray,
        bbox: Tuple[int, int, int, int],
        rgb_crop: Optional[np.ndarray] = None,
    ) -> None:
        """Accumulate confidence-weighted class probabilities and keep clearest crop thumbnail."""
        self.frames_seen += 1
        self.prob_sum += weighted_probs
        self.last_bbox = bbox
        area = max(0, bbox[2] - bbox[0]) * max(0, bbox[3] - bbox[1])
        if rgb_crop is not None and (not self.thumb_jpeg or area > self.best_area):
            self.best_area = area
            self.thumb_jpeg = _encode_crop_thumb_b64(rgb_crop)

    def current_probabilities(self) -> np.ndarray:
        """Return normalized multi-frame probability vector across the 4 classes."""
        total = float(np.sum(self.prob_sum))
        if total <= 1e-8:
            return np.full(len(CLASS_NAMES), 0.25, dtype=np.float64)
        return self.prob_sum / total


class TomatoVisionEngine:
    """Unified inference engine for photos, uploaded videos, and live camera streams."""

    def __init__(
        self,
        yolo_weights: Optional[Path] = None,
        cnn_weights: Optional[Path] = None,
    ) -> None:
        self.yolo_path = yolo_weights or (MODELS_DIR / "yolo_tomato_best.pt")
        self.cnn_path = cnn_weights or (MODELS_DIR / "family_c_best_cnn.pt")

        self.has_custom_yolo = self.yolo_path.exists()
        self.has_trained_cnn = self.cnn_path.exists()

        self.yolo_model = None
        if self.has_custom_yolo:
            from ultralytics import YOLO

            self.yolo_model = YOLO(str(self.yolo_path))
        else:
            # Try loading lightweight YOLOv8n if cached locally without forcing fake training
            local_base = Path("yolov8n.pt")
            if local_base.exists():
                from ultralytics import YOLO

                self.yolo_model = YOLO(str(local_base))

        self.cnn_predictor: Optional[TomatoCNNPredictor] = None
        if self.has_trained_cnn:
            self.cnn_predictor = TomatoCNNPredictor(checkpoint_path=self.cnn_path)

    @property
    def model_status(self) -> str:
        """Report clearly whether custom Roboflow weights are active or awaiting training."""
        if self.has_custom_yolo and self.has_trained_cnn:
            return "Trained YOLOv8 + Family C CNN Active"
        if self.has_custom_yolo:
            return "Trained YOLOv8 Active"
        if self.has_trained_cnn:
            return "Trained Family C CNN Active (Contour Proposal Stage 1)"
        return "Untrained Preview Mode (Awaiting Roboflow Dataset Training)"

    def _classify_crops(
        self,
        rgb_crops: List[np.ndarray],
        spoiled_threshold: float,
    ) -> Tuple[np.ndarray, List[str]]:
        """Classify cropped tomatoes using trained Family C CNN (or transparent fallback preview)."""
        if not rgb_crops:
            return np.zeros((0, len(CLASS_NAMES))), []

        if self.cnn_predictor is not None:
            preds = self.cnn_predictor.predict_crops(rgb_crops, spoiled_threshold=spoiled_threshold)
            prob_matrix = np.array(
                [[p["probabilities"][c] for c in CLASS_NAMES] for p in preds],
                dtype=np.float64,
            )
            labels = [p["class_name"] for p in preds]
            return prob_matrix, labels

        prob_matrix = np.vstack([_heuristic_color_defect_probs(c) for c in rgb_crops])
        idx_preds = predict_with_spoilage_threshold(prob_matrix, spoiled_threshold=spoiled_threshold)
        labels = [CLASS_NAMES[int(i)] for i in idx_preds]
        return prob_matrix, labels

    def _draw_annotations(
        self,
        bgr_frame: np.ndarray,
        items: List[Dict],
        counts: Dict[str, int],
    ) -> np.ndarray:
        """Draw colored bounding boxes, IDs, category labels, and a top live count bar."""
        canvas = bgr_frame.copy()
        h, w = canvas.shape[:2]

        for item in items:
            x1, y1, x2, y2 = item["bbox"]
            cls_name = item["class_name"]
            conf = item["confidence"]
            tid = item.get("track_id")
            color = CLASS_COLORS_BGR.get(cls_name, (0, 200, 255))

            cv2.rectangle(canvas, (x1, y1), (x2, y2), color, 2)
            prefix = f"#{tid} " if tid is not None else ""
            caption = f"{prefix}{cls_name.capitalize()} {int(conf * 100)}%"

            (tw, th), _ = cv2.getTextSize(caption, cv2.FONT_HERSHEY_SIMPLEX, 0.52, 2)
            ty1 = max(0, y1 - th - 8)
            cv2.rectangle(canvas, (x1, ty1), (min(w, x1 + tw + 8), ty1 + th + 8), color, -1)
            cv2.putText(
                canvas,
                caption,
                (x1 + 4, ty1 + th + 2),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.52,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )

        # Draw translucent top status bar showing total and per-class counts
        bar_h = 38
        overlay = canvas.copy()
        cv2.rectangle(overlay, (0, 0), (w, bar_h), (20, 24, 30), -1)
        cv2.addWeighted(overlay, 0.78, canvas, 0.22, 0, canvas)

        total = sum(counts.values())
        hud_text = (
            f"Total: {total} | Unripe: {counts['unripe']} | Ripe: {counts['ripe']} | "
            f"Overripe: {counts['overripe']} | Spoiled: {counts['spoiled']}"
        )
        cv2.putText(
            canvas,
            hud_text,
            (12, 25),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.56,
            (245, 248, 250),
            2,
            cv2.LINE_AA,
        )
        return canvas

    def analyze_photo(
        self,
        bgr_image: np.ndarray,
        conf_threshold: float = 0.45,
        spoiled_threshold: float = DEFAULT_SPOILED_THRESHOLD,
    ) -> Dict:
        """Detect, count, and classify all tomatoes in a single uploaded or captured photo."""
        h, w = bgr_image.shape[:2]
        raw_boxes: List[Tuple[int, int, int, int, float, Optional[str]]] = []

        if self.yolo_model is not None:
            results = self.yolo_model.predict(bgr_image, conf=conf_threshold, verbose=False)
            if results and len(results[0].boxes) > 0:
                names_map = results[0].names
                for box in results[0].boxes:
                    xyxy = box.xyxy[0].cpu().numpy().astype(int)
                    x1, y1 = max(0, int(xyxy[0])), max(0, int(xyxy[1]))
                    x2, y2 = min(w, int(xyxy[2])), min(h, int(xyxy[3]))
                    b_conf = float(box.conf[0].item())
                    raw_cls = names_map.get(int(box.cls[0].item()), "")
                    mapped = normalize_label(str(raw_cls)) if self.has_custom_yolo else None
                    if (x2 - x1) >= 16 and (y2 - y1) >= 16:
                        raw_boxes.append((x1, y1, x2, y2, b_conf, mapped))

        if not raw_boxes:
            proposals = _contour_tomato_proposals(bgr_image)
            for x1, y1, x2, y2, p_conf in proposals:
                raw_boxes.append((x1, y1, x2, y2, p_conf, None))

        # If photo is a close-up single tomato filling the frame, evaluate whole frame directly
        if not raw_boxes:
            raw_boxes.append((8, 8, max(24, w - 8), max(24, h - 8), 0.90, None))

        rgb_full = cv2.cvtColor(bgr_image, cv2.COLOR_BGR2RGB)
        crops = [rgb_full[y1:y2, x1:x2] for x1, y1, x2, y2, _, _ in raw_boxes]
        prob_matrix, cnn_labels = self._classify_crops(crops, spoiled_threshold=spoiled_threshold)

        counts = {c: 0 for c in CLASS_NAMES}
        detections: List[Dict] = []
        recent_crops: List[Dict] = []

        for idx, (x1, y1, x2, y2, det_conf, yolo_mapped_cls) in enumerate(raw_boxes):
            # Prefer Stage 2 CNN ripeness/defect decision when trained; otherwise combine cleanly
            if self.has_trained_cnn or yolo_mapped_cls is None:
                final_cls = cnn_labels[idx]
                cls_conf = float(prob_matrix[idx, CLASS_NAMES.index(final_cls)])
            else:
                final_cls = yolo_mapped_cls
                cls_conf = det_conf

            counts[final_cls] += 1
            detections.append(
                {
                    "track_id": idx + 1,
                    "bbox": (x1, y1, x2, y2),
                    "class_name": final_cls,
                    "confidence": round(cls_conf, 4),
                }
            )
            if len(recent_crops) < 12:
                recent_crops.append(
                    {
                        "track_id": idx + 1,
                        "class_name": final_cls,
                        "confidence": round(cls_conf, 3),
                        "thumb_jpeg": _encode_crop_thumb_b64(crops[idx]),
                    }
                )

        annotated_bgr = self._draw_annotations(bgr_image, detections, counts)
        gradcam_rgb = None
        if len(crops) >= 1 and self.cnn_predictor is not None:
            gradcam_rgb, _ = self.cnn_predictor.explain_crop(crops[0])

        return {
            "total_count": sum(counts.values()),
            "counts": counts,
            "detections": detections,
            "recent_crops": recent_crops,
            "annotated_bgr": annotated_bgr,
            "gradcam_rgb": gradcam_rgb,
            "model_status": self.model_status,
        }


class VideoTrackingSession:
    """Stateful ByteTrack session preventing double-counting on live camera and uploaded videos."""

    def __init__(
        self,
        engine: TomatoVisionEngine,
        conf_threshold: float = 0.45,
        spoiled_threshold: float = DEFAULT_SPOILED_THRESHOLD,
        min_frames_to_count: int = 3,
    ) -> None:
        self.engine = engine
        self.conf_threshold = conf_threshold
        self.spoiled_threshold = spoiled_threshold
        self.min_frames_to_count = min_frames_to_count

        # Create a dedicated YOLO instance per video stream so ByteTrack state stays isolated
        self.tracker_yolo = None
        if engine.has_custom_yolo:
            from ultralytics import YOLO

            self.tracker_yolo = YOLO(str(engine.yolo_path))
        elif Path("yolov8n.pt").exists():
            from ultralytics import YOLO

            self.tracker_yolo = YOLO("yolov8n.pt")

        self.tracks: Dict[int, TrackedTomato] = {}
        self.next_fallback_id = 1
        self.fallback_centroids: Dict[int, Tuple[float, float, int]] = {}
        self.frames_processed = 0
        self.best_snapshot_bgr: Optional[np.ndarray] = None
        self.max_visible_in_frame = -1

    def _match_fallback_tracks(
        self,
        boxes: List[Tuple[int, int, int, int, float]],
        max_dist: float = 75.0,
    ) -> List[Tuple[int, int, int, int, float, int]]:
        """Centroid tracker fallback used only when YOLO ByteTrack weights are not yet present."""
        assigned: List[Tuple[int, int, int, int, float, int]] = []
        used_ids = set()

        for x1, y1, x2, y2, conf in boxes:
            cx, cy = (x1 + x2) / 2.0, (y1 + y2) / 2.0
            best_id = None
            best_dist = max_dist

            for tid, (px, py, last_frame) in list(self.fallback_centroids.items()):
                if tid in used_ids:
                    continue
                if (self.frames_processed - last_frame) > 45:
                    del self.fallback_centroids[tid]
                    continue
                dist = float(np.hypot(cx - px, cy - py))
                if dist < best_dist:
                    best_dist = dist
                    best_id = tid

            if best_id is None:
                best_id = self.next_fallback_id
                self.next_fallback_id += 1

            used_ids.add(best_id)
            self.fallback_centroids[best_id] = (cx, cy, self.frames_processed)
            assigned.append((x1, y1, x2, y2, conf, best_id))

        return assigned

    def get_confirmed_counts(self) -> Dict[str, int]:
        """Compute unique tomato counts across all confirmed Track IDs using multi-frame votes."""
        counts = {c: 0 for c in CLASS_NAMES}
        confirmed_probs: List[np.ndarray] = []

        for trk in self.tracks.values():
            if trk.frames_seen >= self.min_frames_to_count:
                trk.counted = True
                confirmed_probs.append(trk.current_probabilities())

        if confirmed_probs:
            prob_mat = np.vstack(confirmed_probs)
            cls_ids = predict_with_spoilage_threshold(prob_mat, spoiled_threshold=self.spoiled_threshold)
            for cid in cls_ids:
                counts[CLASS_NAMES[int(cid)]] += 1

        return counts

    def process_frame(self, bgr_frame: np.ndarray) -> Tuple[np.ndarray, Dict[str, int]]:
        """Track unique tomatoes in one video frame, update multi-frame votes, and draw live HUD."""
        self.frames_processed += 1
        h, w = bgr_frame.shape[:2]
        tracked_boxes: List[Tuple[int, int, int, int, float, int]] = []

        if self.tracker_yolo is not None:
            results = self.tracker_yolo.track(
                bgr_frame,
                persist=True,
                tracker="bytetrack.yaml",
                conf=self.conf_threshold,
                verbose=False,
            )
            if results and len(results[0].boxes) > 0 and results[0].boxes.id is not None:
                ids = results[0].boxes.id.cpu().numpy().astype(int)
                for box, tid in zip(results[0].boxes, ids):
                    xyxy = box.xyxy[0].cpu().numpy().astype(int)
                    x1, y1 = max(0, int(xyxy[0])), max(0, int(xyxy[1]))
                    x2, y2 = min(w, int(xyxy[2])), min(h, int(xyxy[3]))
                    b_conf = float(box.conf[0].item())
                    if (x2 - x1) >= 16 and (y2 - y1) >= 16:
                        tracked_boxes.append((x1, y1, x2, y2, b_conf, int(tid)))

        if not tracked_boxes and not self.engine.has_custom_yolo:
            proposals = _contour_tomato_proposals(bgr_frame)
            tracked_boxes = self._match_fallback_tracks(proposals)

        rgb_full = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
        crops = [rgb_full[y1:y2, x1:x2] for x1, y1, x2, y2, _, _ in tracked_boxes]
        prob_matrix, _ = self.engine._classify_crops(crops, spoiled_threshold=self.spoiled_threshold)

        visible_items: List[Dict] = []
        for idx, (x1, y1, x2, y2, det_conf, tid) in enumerate(tracked_boxes):
            if tid not in self.tracks:
                self.tracks[tid] = TrackedTomato(track_id=tid)

            # Weight frame vote by detection confidence and relative box clarity
            area_weight = min(1.5, max(0.5, ((x2 - x1) * (y2 - y1)) / 6000.0))
            weighted_vote = prob_matrix[idx] * det_conf * area_weight
            self.tracks[tid].update(weighted_vote, (x1, y1, x2, y2), rgb_crop=crops[idx])

            avg_probs = self.tracks[tid].current_probabilities().reshape(1, -1)
            cls_idx = int(
                predict_with_spoilage_threshold(avg_probs, spoiled_threshold=self.spoiled_threshold)[0]
            )
            cls_name = CLASS_NAMES[cls_idx]
            cls_conf = float(avg_probs[0, cls_idx])

            visible_items.append(
                {
                    "track_id": tid,
                    "bbox": (x1, y1, x2, y2),
                    "class_name": cls_name,
                    "confidence": cls_conf,
                }
            )

        counts = self.get_confirmed_counts()
        annotated = self.engine._draw_annotations(bgr_frame, visible_items, counts)

        if len(visible_items) > self.max_visible_in_frame:
            self.max_visible_in_frame = len(visible_items)
            self.best_snapshot_bgr = annotated.copy()

        return annotated, counts

    def get_recent_crop_strip(self, limit: int = 12) -> List[Dict]:
        """Return newest confirmed tracked tomato thumbnails for the React live feed strip."""
        confirmed = [t for t in self.tracks.values() if t.frames_seen >= self.min_frames_to_count and t.thumb_jpeg]
        confirmed.sort(key=lambda t: t.track_id, reverse=True)
        items: List[Dict] = []
        for trk in confirmed[:limit]:
            avg_probs = trk.current_probabilities().reshape(1, -1)
            cls_idx = int(
                predict_with_spoilage_threshold(avg_probs, spoiled_threshold=self.spoiled_threshold)[0]
            )
            items.append(
                {
                    "track_id": trk.track_id,
                    "class_name": CLASS_NAMES[cls_idx],
                    "confidence": round(float(avg_probs[0, cls_idx]), 3),
                    "thumb_jpeg": trk.thumb_jpeg,
                }
            )
        return items

    def build_session_summary(self) -> Dict:
        """Return final deduplicated counts, percentages, and best frame snapshot on Stop."""
        counts = self.get_confirmed_counts()
        total = sum(counts.values())
        percentages = {
            c: round((counts[c] / total) * 100.0, 1) if total > 0 else 0.0 for c in CLASS_NAMES
        }
        return {
            "frames_processed": self.frames_processed,
            "total_count": total,
            "counts": counts,
            "percentages": percentages,
            "spoiled_threshold": self.spoiled_threshold,
            "model_status": self.engine.model_status,
            "best_snapshot_bgr": self.best_snapshot_bgr,
        }

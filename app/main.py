"""FastAPI backend API and React SPA host supporting both Guest one-off scans and Logged-In history."""

import argparse
import base64
from datetime import datetime
import json
from pathlib import Path
import time
from typing import Dict, Optional
import uuid

import cv2
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import numpy as np
from pydantic import BaseModel

from app.auth import (
    SESSION_MAX_AGE_SECONDS,
    create_session_token,
    hash_password,
    verify_password,
    verify_session_token,
)
from app.database import (
    create_user,
    get_scan_by_id,
    get_user_by_email,
    get_user_by_id,
    get_user_dashboard_stats,
    get_user_scan_history,
    init_db,
    save_scan_session,
    update_scan_pdf_path,
)
from app.pdf_generator import GENERATED_REPORTS_DIR, generate_inspection_pdf
from app.qr_helper import generate_qr_svg
from app.ssl_helper import ensure_local_https_certificates, get_local_lan_ip
from src.config import CLASS_NAMES, DEFAULT_SPOILED_THRESHOLD
from src.inference_engine import TomatoVisionEngine, VideoTrackingSession

APP_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = APP_DIR / "uploads"
STATIC_DIR = APP_DIR / "static"
TEMPLATES_DIR = APP_DIR / "templates"
FRONTEND_DIST_DIR = APP_DIR / "frontend" / "dist"
COOKIE_NAME = "tomatovision_session"

for folder in [UPLOADS_DIR, GENERATED_REPORTS_DIR, STATIC_DIR, TEMPLATES_DIR]:
    folder.mkdir(parents=True, exist_ok=True)

init_db()

app = FastAPI(title="TomatoVision API - ML_Group_37")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
if (FRONTEND_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="react_assets")

templates = Jinja2Templates(directory=str(TEMPLATES_DIR))

vision_engine = TomatoVisionEngine()
active_live_sessions: Dict[str, Dict] = {}
active_video_jobs: Dict[str, Dict] = {}
# Temporary in-memory registry for one-off guest PDF reports (not saved to user DB history)
guest_reports_cache: Dict[str, Dict] = {}


class LoginPayload(BaseModel):
    """JSON request body for optional history sign-in."""

    email: str
    password: str


class RegisterPayload(BaseModel):
    """JSON request body for optional account registration."""

    full_name: str
    email: str
    password: str


def _encode_bgr_to_base64_jpeg(bgr_image: np.ndarray, quality: int = 82) -> str:
    """Encode an OpenCV BGR image into a base64 JPEG string for browser rendering."""
    ok, buf = cv2.imencode(".jpg", bgr_image, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("ascii")


def _get_logged_in_user(request: Request) -> Optional[Dict]:
    """Return signed-in user dictionary if session cookie is present and valid, else None."""
    token = request.cookies.get(COOKIE_NAME)
    user_id = verify_session_token(token)
    if user_id is None:
        return None
    return get_user_by_id(user_id)


def _empty_guest_stats() -> Dict:
    """Default zeroed dashboard KPIs shown in Guest mode."""
    return {
        "total_sessions": 0,
        "total_tomatoes": 0,
        "total_unripe": 0,
        "total_ripe": 0,
        "total_overripe": 0,
        "total_spoiled": 0,
        "marketable_pct": 0.0,
        "spoiled_pct": 0.0,
    }


def _format_report_record(record: Dict) -> Dict:
    """Convert a SQLite scan_sessions row into JSON for the React modal and history table."""
    sid = int(record["id"])
    counts = {
        "unripe": int(record["unripe_count"]),
        "ripe": int(record["ripe_count"]),
        "overripe": int(record["overripe_count"]),
        "spoiled": int(record["spoiled_count"]),
    }
    total = int(record["total_count"])
    percentages = {
        c: round((counts[c] / total) * 100.0, 1) if total > 0 else 0.0 for c in CLASS_NAMES
    }
    has_snap = bool(record.get("snapshot_path") and Path(record["snapshot_path"]).exists())
    return {
        "session_id": sid,
        "saved_to_history": True,
        "scan_mode": record["scan_mode"],
        "environment": record["environment"],
        "created_at": record["created_at"],
        "total_count": total,
        "counts": counts,
        "percentages": percentages,
        "spoiled_threshold": round(float(record["spoiled_threshold"]), 2),
        "model_status": record["model_status"],
        "snapshot_url": f"/api/reports/{sid}/snapshot" if has_snap else None,
        "pdf_download_url": f"/reports/{sid}/download",
    }


def _finalize_and_persist_report(
    user: Optional[Dict],
    scan_mode: str,
    environment: str,
    counts: Dict[str, int],
    spoiled_threshold: float,
    snapshot_bgr: Optional[np.ndarray],
) -> Dict:
    """Build single-page A4 PDF; save permanently to SQLite if logged in, or serve ephemeral guest report."""
    created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    clean_counts = {c: int(counts.get(c, 0)) for c in CLASS_NAMES}
    total = sum(clean_counts.values())
    percentages = {
        c: round((clean_counts[c] / total) * 100.0, 1) if total > 0 else 0.0
        for c in CLASS_NAMES
    }

    # Authenticated path: persist session and PDF into SQLite user history
    if user is not None:
        snap_path_str: Optional[str] = None
        session_id = save_scan_session(
            user_id=int(user["id"]),
            scan_mode=scan_mode,
            environment=environment,
            counts=clean_counts,
            spoiled_threshold=spoiled_threshold,
            model_status=vision_engine.model_status,
        )
        if snapshot_bgr is not None:
            snap_file = GENERATED_REPORTS_DIR / f"snapshot_session_{session_id}.jpg"
            cv2.imwrite(str(snap_file), snapshot_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
            snap_path_str = str(snap_file)

        pdf_file = generate_inspection_pdf(
            session_id=session_id,
            inspector_name=user["full_name"],
            scan_mode=scan_mode,
            environment=environment,
            created_at=created_at,
            counts=clean_counts,
            spoiled_threshold=spoiled_threshold,
            model_status=vision_engine.model_status,
            existing_snapshot_path=Path(snap_path_str) if snap_path_str else None,
        )
        update_scan_pdf_path(session_id, str(pdf_file), snapshot_path=snap_path_str)

        return {
            "session_id": session_id,
            "saved_to_history": True,
            "scan_mode": scan_mode,
            "environment": environment,
            "created_at": created_at,
            "total_count": total,
            "counts": clean_counts,
            "percentages": percentages,
            "spoiled_threshold": round(float(spoiled_threshold), 2),
            "model_status": vision_engine.model_status,
            "snapshot_url": f"/api/reports/{session_id}/snapshot" if snap_path_str else None,
            "pdf_download_url": f"/reports/{session_id}/download",
        }

    # Guest one-off path: generate temporary downloadable A4 PDF without storing DB history
    guest_token = uuid.uuid4().hex[:12]
    guest_tag = f"G-{guest_token[:5].upper()}"
    guest_snap: Optional[Path] = None
    if snapshot_bgr is not None:
        guest_snap = GENERATED_REPORTS_DIR / f"snapshot_guest_{guest_token}.jpg"
        cv2.imwrite(str(guest_snap), snapshot_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])

    pdf_file = generate_inspection_pdf(
        session_id=guest_tag,
        inspector_name="Guest Inspector (One-Off Session)",
        scan_mode=scan_mode,
        environment=environment,
        created_at=created_at,
        counts=clean_counts,
        spoiled_threshold=spoiled_threshold,
        model_status=vision_engine.model_status,
        existing_snapshot_path=guest_snap,
    )

    # Evict oldest guest entry if cache grows beyond 30 ephemeral scans
    if len(guest_reports_cache) >= 30:
        oldest_key = next(iter(guest_reports_cache))
        old_entry = guest_reports_cache.pop(oldest_key, {})
        for fkey in ("pdf_path", "snapshot_path"):
            p_str = old_entry.get(fkey)
            if p_str and Path(p_str).exists():
                try:
                    Path(p_str).unlink()
                except OSError:
                    pass

    guest_reports_cache[guest_token] = {
        "pdf_path": str(pdf_file),
        "snapshot_path": str(guest_snap) if guest_snap else None,
        "tag": guest_tag,
    }

    return {
        "session_id": guest_tag,
        "saved_to_history": False,
        "scan_mode": scan_mode,
        "environment": environment,
        "created_at": created_at,
        "total_count": total,
        "counts": clean_counts,
        "percentages": percentages,
        "spoiled_threshold": round(float(spoiled_threshold), 2),
        "model_status": vision_engine.model_status,
        "snapshot_url": f"/api/guest-reports/{guest_token}/snapshot" if guest_snap else None,
        "pdf_download_url": f"/reports/guest/{guest_token}/download",
    }


# ---------------------------------------------------------------------------
# JSON REST Endpoints for React SPA (Guest + Optional Auth)
# ---------------------------------------------------------------------------


@app.get("/api/system/info")
def api_system_info(request: Request):
    """Return engine status, mobile Wi-Fi HTTPS link, and default threshold."""
    scheme = request.url.scheme
    port = request.url.port or 8000
    return JSONResponse(
        {
            "model_status": vision_engine.model_status,
            "is_trained": vision_engine.has_custom_yolo or vision_engine.has_trained_cnn,
            "default_threshold": DEFAULT_SPOILED_THRESHOLD,
            "mobile_url": f"{scheme}://{get_local_lan_ip()}:{port}",
            "is_https": scheme == "https",
        }
    )


@app.get("/api/system/qr.svg")
def api_mobile_qr_svg(request: Request):
    """Return a crisp scannable SVG QR code pointing to the local Wi-Fi mobile URL."""
    scheme = request.url.scheme
    port = request.url.port or 8000
    mobile_url = f"{scheme}://{get_local_lan_ip()}:{port}"
    svg_str = generate_qr_svg(mobile_url)
    return Response(content=svg_str, media_type="image/svg+xml")


@app.get("/api/auth/me")
def api_auth_me(request: Request):
    """Return currently signed-in user session, or authenticated=False for guest mode."""
    user = _get_logged_in_user(request)
    return JSONResponse({"authenticated": bool(user), "user": user})


@app.post("/api/auth/login")
def api_auth_login(payload: LoginPayload):
    """Authenticate user via JSON to unlock persistent history."""
    user_record = get_user_by_email(payload.email)
    if not user_record or not verify_password(payload.password, user_record["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email address or password.")

    token = create_session_token(user_record["id"], user_record["email"])
    clean_user = get_user_by_id(user_record["id"])
    resp = JSONResponse({"authenticated": True, "user": clean_user})
    resp.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        samesite="lax",
    )
    return resp


@app.post("/api/auth/register")
def api_auth_register(payload: RegisterPayload):
    """Register an account via JSON so future scans save to personal history."""
    if not payload.full_name.strip():
        raise HTTPException(status_code=400, detail="Full name is required.")
    if len(payload.password.strip()) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    if get_user_by_email(payload.email):
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    pw_hash = hash_password(payload.password)
    uid = create_user(full_name=payload.full_name, email=payload.email, password_hash=pw_hash)
    token = create_session_token(uid, payload.email.strip().lower())
    clean_user = get_user_by_id(uid)

    resp = JSONResponse({"authenticated": True, "user": clean_user})
    resp.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        samesite="lax",
    )
    return resp


@app.post("/api/auth/logout")
def api_auth_logout():
    """Sign out and return cleanly to Guest mode."""
    resp = JSONResponse({"authenticated": False})
    resp.delete_cookie(COOKIE_NAME)
    return resp


@app.get("/api/dashboard")
def api_dashboard_data(request: Request):
    """Return saved KPI stats and history if signed in, or clean Guest defaults otherwise."""
    user = _get_logged_in_user(request)
    scheme = request.url.scheme
    port = request.url.port or 8000

    if user:
        stats = get_user_dashboard_stats(user["id"])
        raw_history = get_user_scan_history(user["id"], limit=60)
        formatted_history = [_format_report_record(r) for r in raw_history]
    else:
        stats = _empty_guest_stats()
        formatted_history = []

    return JSONResponse(
        {
            "authenticated": bool(user),
            "user": user,
            "stats": stats,
            "history": formatted_history,
            "model_status": vision_engine.model_status,
            "mobile_url": f"{scheme}://{get_local_lan_ip()}:{port}",
            "is_https": scheme == "https",
        }
    )


@app.get("/api/reports/{session_id}/snapshot")
def api_get_report_snapshot(session_id: int, request: Request):
    """Serve saved annotated inspection snapshot for a signed-in user's history item."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Sign in required for saved history.")

    record = get_scan_by_id(session_id=session_id, user_id=user["id"])
    if not record or not record.get("snapshot_path"):
        raise HTTPException(status_code=404, detail="Snapshot image not available.")

    snap_path = Path(record["snapshot_path"])
    if not snap_path.exists():
        raise HTTPException(status_code=404, detail="Snapshot file missing on disk.")
    return FileResponse(path=str(snap_path), media_type="image/jpeg")


@app.get("/api/guest-reports/{guest_token}/snapshot")
def api_get_guest_snapshot(guest_token: str):
    """Serve ephemeral annotated snapshot for a one-off guest scan."""
    entry = guest_reports_cache.get(guest_token)
    if not entry or not entry.get("snapshot_path"):
        raise HTTPException(status_code=404, detail="Guest snapshot expired or unavailable.")
    snap_path = Path(entry["snapshot_path"])
    if not snap_path.exists():
        raise HTTPException(status_code=404, detail="Guest snapshot missing.")
    return FileResponse(path=str(snap_path), media_type="image/jpeg")


@app.get("/reports/guest/{guest_token}/download")
def download_guest_pdf_report(guest_token: str):
    """Download single-page A4 PDF report for a one-off guest scan without requiring sign-in."""
    entry = guest_reports_cache.get(guest_token)
    if not entry or not entry.get("pdf_path"):
        raise HTTPException(status_code=404, detail="Guest PDF report expired or not found.")
    pdf_path = Path(entry["pdf_path"])
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Guest PDF file missing.")
    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=f"TomatoVision_Report_{entry['tag']}.pdf",
    )


@app.get("/reports/{session_id}/download")
def download_pdf_report(session_id: int, request: Request):
    """Download saved single-page A4 PDF report belonging to a signed-in user."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Sign in required to access saved reports.")

    record = get_scan_by_id(session_id=session_id, user_id=user["id"])
    if not record:
        raise HTTPException(status_code=404, detail="Report session not found.")

    pdf_path = Path(record["pdf_path"]) if record.get("pdf_path") else None
    snap = Path(record["snapshot_path"]) if record.get("snapshot_path") else None
    if not pdf_path or not pdf_path.exists():
        counts = {
            "unripe": record["unripe_count"],
            "ripe": record["ripe_count"],
            "overripe": record["overripe_count"],
            "spoiled": record["spoiled_count"],
        }
        pdf_path = generate_inspection_pdf(
            session_id=session_id,
            inspector_name=user["full_name"],
            scan_mode=record["scan_mode"],
            environment=record["environment"],
            created_at=record["created_at"],
            counts=counts,
            spoiled_threshold=record["spoiled_threshold"],
            model_status=record["model_status"],
            existing_snapshot_path=snap,
        )
        update_scan_pdf_path(session_id, str(pdf_path))

    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=f"TomatoVision_Report_Session_{session_id}.pdf",
    )


# ---------------------------------------------------------------------------
# Vision Studio APIs (Open to BOTH Guest One-Off Users and Signed-In Users)
# ---------------------------------------------------------------------------


@app.post("/api/live/start")
def start_live_session(
    request: Request,
    environment: str = Form("Farm / On-Vine"),
    spoiled_threshold: float = Form(DEFAULT_SPOILED_THRESHOLD),
):
    """Initialize a stateful ByteTrack session for live camera frames (guest or signed-in)."""
    user = _get_logged_in_user(request)
    live_id = uuid.uuid4().hex
    tracker = VideoTrackingSession(
        engine=vision_engine,
        spoiled_threshold=float(spoiled_threshold),
        min_frames_to_count=3,
    )
    active_live_sessions[live_id] = {
        "user": user,
        "environment": environment,
        "tracker": tracker,
        "started_at": time.time(),
    }
    return JSONResponse({"live_id": live_id, "model_status": vision_engine.model_status})


@app.post("/api/live/frame")
async def process_live_frame(
    live_id: str = Form(...),
    spoiled_threshold: float = Form(DEFAULT_SPOILED_THRESHOLD),
    frame: UploadFile = File(...),
):
    """Process one live camera frame, returning annotated JPEG, counts, and crop thumbnails."""
    ctx = active_live_sessions.get(live_id)
    if not ctx:
        raise HTTPException(status_code=404, detail="Live session not found.")

    raw_bytes = await frame.read()
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise HTTPException(status_code=400, detail="Invalid video frame.")

    tracker: VideoTrackingSession = ctx["tracker"]
    tracker.spoiled_threshold = float(spoiled_threshold)
    annotated, counts = tracker.process_frame(bgr)
    b64_img = _encode_bgr_to_base64_jpeg(annotated, quality=78)

    return JSONResponse(
        {
            "annotated_jpeg": b64_img,
            "total_count": sum(counts.values()),
            "counts": counts,
            "recent_crops": tracker.get_recent_crop_strip(limit=10),
            "frames_processed": tracker.frames_processed,
        }
    )


@app.post("/api/live/stop")
def stop_live_session(request: Request, live_id: str = Form(...)):
    """Finalize live camera session; persist to history if logged in, or build guest PDF."""
    ctx = active_live_sessions.pop(live_id, None)
    if not ctx:
        raise HTTPException(status_code=404, detail="Live session not found.")

    current_user = _get_logged_in_user(request) or ctx["user"]
    tracker: VideoTrackingSession = ctx["tracker"]
    summary = tracker.build_session_summary()
    report_meta = _finalize_and_persist_report(
        user=current_user,
        scan_mode="Live Camera",
        environment=ctx["environment"],
        counts=summary["counts"],
        spoiled_threshold=tracker.spoiled_threshold,
        snapshot_bgr=summary["best_snapshot_bgr"],
    )
    return JSONResponse(report_meta)


@app.post("/api/video/upload")
async def upload_video_for_live_preview(
    request: Request,
    environment: str = Form("Farm / On-Vine"),
    spoiled_threshold: float = Form(DEFAULT_SPOILED_THRESHOLD),
    video_file: UploadFile = File(...),
):
    """Save an uploaded video clip and create a streaming ByteTrack preview job."""
    user = _get_logged_in_user(request)
    suffix = Path(video_file.filename or "clip.mp4").suffix.lower()
    if suffix not in {".mp4", ".mov", ".avi", ".mkv", ".webm"}:
        raise HTTPException(status_code=400, detail="Unsupported video file format.")

    job_id = uuid.uuid4().hex
    saved_path = UPLOADS_DIR / f"upload_{job_id}{suffix}"
    content = await video_file.read()
    with open(saved_path, "wb") as f:
        f.write(content)

    active_video_jobs[job_id] = {
        "user": user,
        "video_path": saved_path,
        "environment": environment,
        "spoiled_threshold": float(spoiled_threshold),
        "stop_requested": False,
        "tracker": VideoTrackingSession(
            engine=vision_engine,
            spoiled_threshold=float(spoiled_threshold),
            min_frames_to_count=3,
        ),
    }
    return JSONResponse({"job_id": job_id})


@app.post("/api/video/stop/{job_id}")
def request_uploaded_video_stop(job_id: str):
    """Signal a running uploaded video stream to stop early and generate its PDF report."""
    job = active_video_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Video analysis job not found.")

    job["stop_requested"] = True
    return JSONResponse({"stopping": True})


@app.get("/api/video/stream/{job_id}")
def stream_uploaded_video_analysis(job_id: str, request: Request):
    """Stream annotated video frames, live running counts, and crop thumbnails via SSE."""
    job = active_video_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Video analysis job not found.")

    current_user = _get_logged_in_user(request) or job["user"]

    def event_generator():
        video_path: Path = job["video_path"]
        tracker: VideoTrackingSession = job["tracker"]
        cap = cv2.VideoCapture(str(video_path))
        total_frames = max(int(cap.get(cv2.CAP_PROP_FRAME_COUNT)), 1)
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 24.0)
        frame_stride = 2 if fps > 22.0 else 1
        frame_idx = 0

        try:
            while cap.isOpened() and not job["stop_requested"]:
                ret, bgr = cap.read()
                if not ret:
                    break
                frame_idx += 1
                if frame_idx % frame_stride != 0:
                    continue

                h, w = bgr.shape[:2]
                if w > 800:
                    scale = 800.0 / w
                    bgr = cv2.resize(bgr, (800, int(h * scale)), interpolation=cv2.INTER_AREA)

                annotated, counts = tracker.process_frame(bgr)
                progress_pct = min(99.0, round((frame_idx / total_frames) * 100.0, 1))
                payload = {
                    "type": "frame",
                    "progress": progress_pct,
                    "annotated_jpeg": _encode_bgr_to_base64_jpeg(annotated, quality=78),
                    "total_count": sum(counts.values()),
                    "counts": counts,
                    "recent_crops": tracker.get_recent_crop_strip(limit=10),
                }
                yield f"data: {json.dumps(payload)}\n\n"
        finally:
            cap.release()
            try:
                video_path.unlink()
            except OSError:
                pass

        summary = tracker.build_session_summary()
        report_meta = _finalize_and_persist_report(
            user=current_user,
            scan_mode="Uploaded Video",
            environment=job["environment"],
            counts=summary["counts"],
            spoiled_threshold=tracker.spoiled_threshold,
            snapshot_bgr=summary["best_snapshot_bgr"],
        )
        active_video_jobs.pop(job_id, None)
        yield f"data: {json.dumps({'type': 'complete', 'report': report_meta})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.post("/api/photo/analyze")
async def analyze_uploaded_photo(
    request: Request,
    environment: str = Form("Harvested Batch"),
    spoiled_threshold: float = Form(DEFAULT_SPOILED_THRESHOLD),
    photo_file: UploadFile = File(...),
):
    """Detect, count, and grade tomatoes in an uploaded photo (guest or signed-in)."""
    user = _get_logged_in_user(request)
    raw_bytes = await photo_file.read()
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise HTTPException(status_code=400, detail="Could not decode uploaded image file.")

    h, w = bgr.shape[:2]
    if w > 1100:
        scale = 1100.0 / w
        bgr = cv2.resize(bgr, (1100, int(h * scale)), interpolation=cv2.INTER_AREA)

    analysis = vision_engine.analyze_photo(
        bgr_image=bgr,
        spoiled_threshold=float(spoiled_threshold),
    )

    report_meta = _finalize_and_persist_report(
        user=user,
        scan_mode="Uploaded Photo",
        environment=environment,
        counts=analysis["counts"],
        spoiled_threshold=float(spoiled_threshold),
        snapshot_bgr=analysis["annotated_bgr"],
    )

    gradcam_b64 = None
    if analysis["gradcam_rgb"] is not None:
        gradcam_bgr = cv2.cvtColor(analysis["gradcam_rgb"], cv2.COLOR_RGB2BGR)
        gradcam_b64 = _encode_bgr_to_base64_jpeg(gradcam_bgr, quality=88)

    return JSONResponse(
        {
            "annotated_jpeg": _encode_bgr_to_base64_jpeg(analysis["annotated_bgr"], quality=88),
            "gradcam_jpeg": gradcam_b64,
            "recent_crops": analysis["recent_crops"],
            "report": report_meta,
        }
    )


# ---------------------------------------------------------------------------
# React SPA Entry & Fallback Routing
# ---------------------------------------------------------------------------


@app.get("/", response_class=HTMLResponse)
def spa_root():
    """Serve React SPA directly into the Dashboard after the intro animation."""
    spa_index = FRONTEND_DIST_DIR / "index.html"
    if spa_index.exists():
        return FileResponse(str(spa_index), media_type="text/html")
    return RedirectResponse(url="/dashboard", status_code=303)


@app.get("/{full_path:path}", response_class=HTMLResponse)
def spa_catch_all(full_path: str):
    """Route client-side React paths (/dashboard, /studio, /history) to index.html."""
    if full_path.startswith("api/") or full_path.startswith("reports/"):
        raise HTTPException(status_code=404, detail="Endpoint not found.")

    spa_index = FRONTEND_DIST_DIR / "index.html"
    if spa_index.exists():
        candidate = FRONTEND_DIST_DIR / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(spa_index), media_type="text/html")

    return RedirectResponse(url="/", status_code=303)


def main() -> None:
    """Start the FastAPI + React SPA server (supports mobile Wi-Fi HTTPS access)."""
    import uvicorn

    parser = argparse.ArgumentParser(description="Run TomatoVision Web Server.")
    parser.add_argument("--host", type=str, default="0.0.0.0", help="Bind address.")
    parser.add_argument("--port", type=int, default=8000, help="Port number.")
    parser.add_argument(
        "--https",
        action="store_true",
        help="Auto-generate local SSL certificate so mobile phone back cameras work over Wi-Fi.",
    )
    parser.add_argument("--ssl-cert", type=str, default=None, help="Optional custom SSL cert file.")
    parser.add_argument("--ssl-key", type=str, default=None, help="Optional custom SSL key file.")
    args = parser.parse_args()

    cert_file = args.ssl_cert
    key_file = args.ssl_key
    lan_ip = get_local_lan_ip()

    if args.https and not (cert_file and key_file):
        c_path, k_path, lan_ip = ensure_local_https_certificates()
        cert_file = str(c_path)
        key_file = str(k_path)

    scheme = "https" if (cert_file and key_file) else "http"
    print("------------------------------------------------------------")
    print("TomatoVision React + FastAPI Studio Starting (ML_Group_37)")
    print(f"  PC Browser URL:      {scheme}://localhost:{args.port}")
    print(f"  Mobile Wi-Fi URL:    {scheme}://{lan_ip}:{args.port}")
    if scheme == "https":
        print("  Note: On first visit, click Advanced -> Proceed to unlock camera.")
    else:
        print("  Tip: Run with --https to unlock mobile phone back camera over Wi-Fi.")
    print("------------------------------------------------------------")

    uvicorn.run(
        "app.main:app",
        host=args.host,
        port=args.port,
        ssl_certfile=cert_file,
        ssl_keyfile=key_file,
        reload=False,
    )


if __name__ == "__main__":
    main()

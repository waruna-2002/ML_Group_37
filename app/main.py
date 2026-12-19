"""FastAPI backend API and React SPA host for TomatoVision (ML_Group_37)."""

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
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, StreamingResponse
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


class LoginPayload(BaseModel):
    """JSON request body for React sign-in."""

    email: str
    password: str


class RegisterPayload(BaseModel):
    """JSON request body for React account creation."""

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
    """Read and verify the signed session cookie, returning the user record if valid."""
    token = request.cookies.get(COOKIE_NAME)
    user_id = verify_session_token(token)
    if user_id is None:
        return None
    return get_user_by_id(user_id)


def _format_report_record(record: Dict) -> Dict:
    """Convert a SQLite scan_sessions row into clean JSON for the React modal and history table."""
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
    user: Dict,
    scan_mode: str,
    environment: str,
    counts: Dict[str, int],
    spoiled_threshold: float,
    snapshot_bgr: Optional[np.ndarray],
) -> Dict:
    """Save scan results to SQLite, build single-page A4 PDF, and return report JSON."""
    created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    snap_path_str: Optional[str] = None

    session_id = save_scan_session(
        user_id=int(user["id"]),
        scan_mode=scan_mode,
        environment=environment,
        counts=counts,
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
        counts=counts,
        spoiled_threshold=spoiled_threshold,
        model_status=vision_engine.model_status,
        existing_snapshot_path=Path(snap_path_str) if snap_path_str else None,
    )
    update_scan_pdf_path(session_id, str(pdf_file), snapshot_path=snap_path_str)

    total = sum(int(counts.get(c, 0)) for c in CLASS_NAMES)
    percentages = {
        c: round((int(counts.get(c, 0)) / total) * 100.0, 1) if total > 0 else 0.0
        for c in CLASS_NAMES
    }

    return {
        "session_id": session_id,
        "scan_mode": scan_mode,
        "environment": environment,
        "created_at": created_at,
        "total_count": total,
        "counts": {c: int(counts.get(c, 0)) for c in CLASS_NAMES},
        "percentages": percentages,
        "spoiled_threshold": round(float(spoiled_threshold), 2),
        "model_status": vision_engine.model_status,
        "snapshot_url": f"/api/reports/{session_id}/snapshot" if snap_path_str else None,
        "pdf_download_url": f"/reports/{session_id}/download",
    }


# ---------------------------------------------------------------------------
# JSON REST Endpoints for React SPA
# ---------------------------------------------------------------------------


@app.get("/api/system/info")
def api_system_info(request: Request):
    """Return engine status, mobile Wi-Fi HTTPS link, and default threshold for React."""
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


@app.get("/api/auth/me")
def api_auth_me(request: Request):
    """Return currently signed-in user session for React startup hydration."""
    user = _get_logged_in_user(request)
    return JSONResponse({"authenticated": bool(user), "user": user})


@app.post("/api/auth/login")
def api_auth_login(payload: LoginPayload):
    """Authenticate user via JSON and attach signed HTTP-only session cookie."""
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
    """Register a new user via JSON and immediately issue a signed session cookie."""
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
    """Clear session cookie from React client."""
    resp = JSONResponse({"authenticated": False})
    resp.delete_cookie(COOKIE_NAME)
    return resp


@app.get("/api/dashboard")
def api_dashboard_data(request: Request):
    """Return KPI statistics and formatted inspection history list for React charts and tables."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

    stats = get_user_dashboard_stats(user["id"])
    raw_history = get_user_scan_history(user["id"], limit=60)
    formatted_history = [_format_report_record(r) for r in raw_history]
    scheme = request.url.scheme
    port = request.url.port or 8000

    return JSONResponse(
        {
            "user": user,
            "stats": stats,
            "history": formatted_history,
            "model_status": vision_engine.model_status,
            "mobile_url": f"{scheme}://{get_local_lan_ip()}:{port}",
            "is_https": scheme == "https",
        }
    )


@app.get("/api/reports/{session_id}")
def api_get_single_report(session_id: int, request: Request):
    """Return metadata for a specific saved scan session for the in-app report modal."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

    record = get_scan_by_id(session_id=session_id, user_id=user["id"])
    if not record:
        raise HTTPException(status_code=404, detail="Report session not found.")
    return JSONResponse(_format_report_record(record))


@app.get("/api/reports/{session_id}/snapshot")
def api_get_report_snapshot(session_id: int, request: Request):
    """Serve the saved annotated inspection snapshot image for the React report modal."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

    record = get_scan_by_id(session_id=session_id, user_id=user["id"])
    if not record or not record.get("snapshot_path"):
        raise HTTPException(status_code=404, detail="Snapshot image not available.")

    snap_path = Path(record["snapshot_path"])
    if not snap_path.exists():
        raise HTTPException(status_code=404, detail="Snapshot file missing on disk.")
    return FileResponse(path=str(snap_path), media_type="image/jpeg")


@app.get("/reports/{session_id}/download")
def download_pdf_report(session_id: int, request: Request):
    """Download single-page A4 PDF report belonging to the authenticated user."""
    user = _get_logged_in_user(request)
    if not user:
        return RedirectResponse(url="/login", status_code=303)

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
# Vision Studio APIs: Live Camera, Uploaded Video SSE, and Photo + Grad-CAM
# ---------------------------------------------------------------------------


@app.post("/api/live/start")
def start_live_session(
    request: Request,
    environment: str = Form("Farm / On-Vine"),
    spoiled_threshold: float = Form(DEFAULT_SPOILED_THRESHOLD),
):
    """Initialize a stateful ByteTrack session for live camera frames."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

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
    request: Request,
    live_id: str = Form(...),
    spoiled_threshold: float = Form(DEFAULT_SPOILED_THRESHOLD),
    frame: UploadFile = File(...),
):
    """Process one live camera frame, returning annotated JPEG, counts, and crop thumbnails."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

    ctx = active_live_sessions.get(live_id)
    if not ctx or ctx["user"]["id"] != user["id"]:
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
    """Finalize live camera session, persist to SQLite, and return single-page PDF metadata."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

    ctx = active_live_sessions.pop(live_id, None)
    if not ctx or ctx["user"]["id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Live session not found.")

    tracker: VideoTrackingSession = ctx["tracker"]
    summary = tracker.build_session_summary()
    report_meta = _finalize_and_persist_report(
        user=user,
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
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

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
def request_uploaded_video_stop(job_id: str, request: Request):
    """Signal a running uploaded video stream to stop early and generate its PDF report."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

    job = active_video_jobs.get(job_id)
    if not job or job["user"]["id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Video analysis job not found.")

    job["stop_requested"] = True
    return JSONResponse({"stopping": True})


@app.get("/api/video/stream/{job_id}")
def stream_uploaded_video_analysis(job_id: str, request: Request):
    """Stream annotated video frames, live running counts, and crop thumbnails via SSE."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

    job = active_video_jobs.get(job_id)
    if not job or job["user"]["id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Video analysis job not found.")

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
            user=job["user"],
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
    """Detect, count, and grade tomatoes in an uploaded photo and return crops + PDF report."""
    user = _get_logged_in_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")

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


def _serve_react_or_fallback(request: Request, fallback_template: str, ctx: Dict):
    """Serve compiled React SPA index.html when built, otherwise render Jinja2 fallback."""
    spa_index = FRONTEND_DIST_DIR / "index.html"
    if spa_index.exists():
        return FileResponse(str(spa_index), media_type="text/html")
    return templates.TemplateResponse(request, fallback_template, ctx)


@app.get("/", response_class=HTMLResponse)
def spa_root(request: Request):
    """Serve React Hero Landing Page or fallback redirect."""
    spa_index = FRONTEND_DIST_DIR / "index.html"
    if spa_index.exists():
        return FileResponse(str(spa_index), media_type="text/html")
    user = _get_logged_in_user(request)
    return RedirectResponse(url="/dashboard" if user else "/login", status_code=303)


@app.get("/{full_path:path}", response_class=HTMLResponse)
def spa_catch_all(full_path: str, request: Request):
    """Route client-side React paths (/login, /dashboard, /studio, /history) to index.html."""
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

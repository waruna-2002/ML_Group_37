"""FastAPI web server for TomatoVision live camera, video upload, photo grading, and PDF reports."""

import argparse
import base64
from datetime import datetime
import json
from pathlib import Path
import time
import uuid
from typing import Dict, Optional

import cv2
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import numpy as np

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
COOKIE_NAME = "tomatovision_session"

for folder in [UPLOADS_DIR, GENERATED_REPORTS_DIR, STATIC_DIR, TEMPLATES_DIR]:
    folder.mkdir(parents=True, exist_ok=True)

init_db()

app = FastAPI(title="TomatoVision - ML_Group_37")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))

# Shared inference engine and active per-user video/live tracking sessions
vision_engine = TomatoVisionEngine()
active_live_sessions: Dict[str, Dict] = {}
active_video_jobs: Dict[str, Dict] = {}


def _encode_bgr_to_base64_jpeg(bgr_image: np.ndarray, quality: int = 82) -> str:
    """Encode an OpenCV BGR image into a base64 JPEG data string for browser preview."""
    ok, buf = cv2.imencode(".jpg", bgr_image, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return base64.b64encode(buf.tobytes()).decode("ascii")


def _get_logged_in_user(request: Request) -> Optional[Dict]:
    """Read and verify the signed session cookie, returning the user dictionary if valid."""
    token = request.cookies.get(COOKIE_NAME)
    user_id = verify_session_token(token)
    if user_id is None:
        return None
    return get_user_by_id(user_id)


def _finalize_and_persist_report(
    user: Dict,
    scan_mode: str,
    environment: str,
    counts: Dict[str, int],
    spoiled_threshold: float,
    snapshot_bgr: Optional[np.ndarray],
) -> Dict:
    """Save a completed scan to SQLite, generate its PDF report, and return UI metadata."""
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
    update_scan_pdf_path(session_id, str(pdf_file))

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
        "pdf_download_url": f"/reports/{session_id}/download",
    }


@app.get("/", response_class=HTMLResponse)
def index_redirect(request: Request):
    """Redirect root visits to dashboard if authenticated, otherwise to login page."""
    user = _get_logged_in_user(request)
    return RedirectResponse(url="/dashboard" if user else "/login", status_code=303)


@app.get("/login", response_class=HTMLResponse)
def login_page(request: Request):
    """Render user sign-in form."""
    if _get_logged_in_user(request):
        return RedirectResponse(url="/dashboard", status_code=303)
    return templates.TemplateResponse(request, "login.html", {"error": None})


@app.post("/login", response_class=HTMLResponse)
def login_submit(
    request: Request,
    email: str = Form(...),
    password: str = Form(...),
):
    """Validate user credentials and issue a signed HTTP-only session cookie."""
    user_record = get_user_by_email(email)
    if not user_record or not verify_password(password, user_record["password_hash"]):
        return templates.TemplateResponse(
            request,
            "login.html",
            {"error": "Invalid email address or password."},
            status_code=401,
        )

    token = create_session_token(user_record["id"], user_record["email"])
    response = RedirectResponse(url="/dashboard", status_code=303)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        samesite="lax",
    )
    return response


@app.get("/register", response_class=HTMLResponse)
def register_page(request: Request):
    """Render new user account registration form."""
    if _get_logged_in_user(request):
        return RedirectResponse(url="/dashboard", status_code=303)
    return templates.TemplateResponse(request, "register.html", {"error": None})


@app.post("/register", response_class=HTMLResponse)
def register_submit(
    request: Request,
    full_name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...),
):
    """Create a new inspector account in SQLite and sign the user in immediately."""
    if len(password.strip()) < 6:
        return templates.TemplateResponse(
            request,
            "register.html",
            {"error": "Password must be at least 6 characters long."},
            status_code=400,
        )

    if get_user_by_email(email):
        return templates.TemplateResponse(
            request,
            "register.html",
            {"error": "An account with this email already exists."},
            status_code=400,
        )

    pw_hash = hash_password(password)
    user_id = create_user(full_name=full_name, email=email, password_hash=pw_hash)
    token = create_session_token(user_id, email.strip().lower())

    response = RedirectResponse(url="/dashboard", status_code=303)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        samesite="lax",
    )
    return response


@app.get("/logout")
def logout_user():
    """Clear authentication cookie and return to login screen."""
    response = RedirectResponse(url="/login", status_code=303)
    response.delete_cookie(COOKIE_NAME)
    return response


@app.get("/dashboard", response_class=HTMLResponse)
def dashboard_page(request: Request):
    """Display summary metrics and past tomato inspection PDF history."""
    user = _get_logged_in_user(request)
    if not user:
        return RedirectResponse(url="/login", status_code=303)

    stats = get_user_dashboard_stats(user["id"])
    history = get_user_scan_history(user["id"], limit=50)
    scheme = request.url.scheme
    port = request.url.port or 8000
    return templates.TemplateResponse(
        request,
        "dashboard.html",
        {
            "user": user,
            "stats": stats,
            "history": history,
            "model_status": vision_engine.model_status,
            "mobile_url": f"{scheme}://{get_local_lan_ip()}:{port}",
        },
    )


@app.get("/scanner", response_class=HTMLResponse)
def scanner_page(request: Request, mode: str = "live"):
    """Render unified inspection studio for Live Camera, Uploaded Video, and Photo modes."""
    user = _get_logged_in_user(request)
    if not user:
        return RedirectResponse(url="/login", status_code=303)

    active_mode = mode if mode in {"live", "video", "photo"} else "live"
    scheme = request.url.scheme
    port = request.url.port or 8000
    return templates.TemplateResponse(
        request,
        "scanner.html",
        {
            "user": user,
            "initial_mode": active_mode,
            "default_threshold": DEFAULT_SPOILED_THRESHOLD,
            "model_status": vision_engine.model_status,
            "mobile_url": f"{scheme}://{get_local_lan_ip()}:{port}",
            "is_https": scheme == "https",
        },
    )


@app.get("/reports/{session_id}/download")
def download_pdf_report(session_id: int, request: Request):
    """Download the PDF quality report for a completed scan belonging to the current user."""
    user = _get_logged_in_user(request)
    if not user:
        return RedirectResponse(url="/login", status_code=303)

    record = get_scan_by_id(session_id=session_id, user_id=user["id"])
    if not record:
        raise HTTPException(status_code=404, detail="Report session not found.")

    pdf_path = Path(record["pdf_path"]) if record.get("pdf_path") else None
    if not pdf_path or not pdf_path.exists():
        # Rebuild PDF on demand if local report cache was cleared
        counts = {
            "unripe": record["unripe_count"],
            "ripe": record["ripe_count"],
            "overripe": record["overripe_count"],
            "spoiled": record["spoiled_count"],
        }
        snap = Path(record["snapshot_path"]) if record.get("snapshot_path") else None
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
# Mode 1 API: Live Camera Stream (Laptop Webcam & Mobile Phone Back Camera)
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
    """Process one live camera frame, update ByteTrack IDs, and return annotated JPEG + counts."""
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
            "frames_processed": tracker.frames_processed,
        }
    )


@app.post("/api/live/stop")
def stop_live_session(
    request: Request,
    live_id: str = Form(...),
):
    """Stop active live camera session, save history to SQLite, and build downloadable PDF."""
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


# ---------------------------------------------------------------------------
# Mode 2 API: Uploaded Video with Real-Time Playback Preview & Running Count
# ---------------------------------------------------------------------------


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
        "report": None,
    }
    return JSONResponse({"job_id": job_id})


@app.post("/api/video/stop/{job_id}")
def request_uploaded_video_stop(job_id: str, request: Request):
    """Signal a running uploaded video stream to stop immediately and generate its PDF report."""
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
    """Stream annotated video frames and live running counts via Server-Sent Events."""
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
        # Process every 2nd frame on dense high-FPS videos to keep live preview smooth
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

                # Resize oversized 4K mobile frames to 800px width for crisp, fast browser preview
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
        done_payload = {"type": "complete", "report": report_meta}
        yield f"data: {json.dumps(done_payload)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


# ---------------------------------------------------------------------------
# Mode 3 API: Photo Upload & Grad-CAM Visual Explanation
# ---------------------------------------------------------------------------


@app.post("/api/photo/analyze")
async def analyze_uploaded_photo(
    request: Request,
    environment: str = Form("Harvested Batch"),
    spoiled_threshold: float = Form(DEFAULT_SPOILED_THRESHOLD),
    photo_file: UploadFile = File(...),
):
    """Detect, count, and grade tomatoes in an uploaded photo and generate an instant PDF report."""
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
            "report": report_meta,
        }
    )


def main() -> None:
    """Start the FastAPI web server on local network (supports mobile Wi-Fi HTTPS access)."""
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
    print("TomatoVision Web Server Starting (ML_Group_37)")
    print(f"  PC Browser URL:      {scheme}://localhost:{args.port}")
    print(f"  Mobile Wi-Fi URL:    {scheme}://{lan_ip}:{args.port}")
    if scheme == "https":
        print("  Note: On first mobile visit, tap Advanced -> Proceed to unlock phone back camera.")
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

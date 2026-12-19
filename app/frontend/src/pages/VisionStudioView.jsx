import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Download,
  Eye,
  Film,
  Image as ImageIcon,
  Play,
  Sliders,
  Square,
  Upload,
  Video,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const TONES = {
  unripe: "#34d399",
  ripe: "#f43f5e",
  overripe: "#fbbf24",
  spoiled: "#a78bfa",
};

const DOTS = {
  unripe: "bg-emerald-400",
  ripe: "bg-rose-500",
  overripe: "bg-amber-400",
  spoiled: "bg-violet-400",
};

// Distraction-free monochrome Vision Studio HUD for Live Camera, Video Stream, and Photo CAM
export default function VisionStudioView({
  mode = "live",
  onModeChange,
  defaultThreshold = 0.35,
  onReportGenerated,
}) {
  const [environment, setEnvironment] = useState("Farm / On-Vine");
  const [threshold, setThreshold] = useState(defaultThreshold);
  const [facingMode, setFacingMode] = useState("environment");

  const [cameraPreviewOn, setCameraPreviewOn] = useState(false);
  const [isTrackingLive, setIsTrackingLive] = useState(false);
  const [isVideoStreaming, setIsVideoStreaming] = useState(false);
  const [isPhotoLoading, setIsPhotoLoading] = useState(false);

  const [annotatedB64, setAnnotatedB64] = useState("");
  const [gradcamB64, setGradcamB64] = useState("");
  const [photoViewMode, setPhotoViewMode] = useState("boxes");
  const [counts, setCounts] = useState({ unripe: 0, ripe: 0, overripe: 0, spoiled: 0 });
  const [totalCount, setTotalCount] = useState(0);
  const [recentCrops, setRecentCrops] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [fpsText, setFpsText] = useState("Idle");
  const [videoProgress, setVideoProgress] = useState(0);
  const [latestReport, setLatestReport] = useState(null);

  const [videoFile, setVideoFile] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);

  const videoElRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const liveIdRef = useRef(null);
  const trackingActiveRef = useRef(false);
  const thresholdRef = useRef(threshold);
  const lastFrameTimeRef = useRef(0);
  const stepCounterRef = useRef(0);
  const eventSourceRef = useRef(null);
  const videoJobIdRef = useRef(null);

  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);

  useEffect(() => {
    return () => {
      stopHardwareCamera();
      if (eventSourceRef.current) eventSourceRef.current.close();
    };
  }, []);

  const resetMetrics = () => {
    setCounts({ unripe: 0, ripe: 0, overripe: 0, spoiled: 0 });
    setTotalCount(0);
    setRecentCrops([]);
    setTimeline([]);
    setAnnotatedB64("");
    setGradcamB64("");
    setLatestReport(null);
    stepCounterRef.current = 0;
  };

  const pushTimelinePoint = (newTotal) => {
    stepCounterRef.current += 1;
    const step = stepCounterRef.current;
    setTimeline((prev) => [...prev, { t: `${step}`, Total: newTotal }].slice(-30));
  };

  // -------------------------------------------------------------------------
  // Mode 1: Live Camera Preview & ByteTrack AI Tracking
  // -------------------------------------------------------------------------
  const stopHardwareCamera = () => {
    trackingActiveRef.current = false;
    setIsTrackingLive(false);
    setCameraPreviewOn(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoElRef.current) videoElRef.current.srcObject = null;
  };

  const openCameraPreview = async (requestedFacing = facingMode) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert(
        "Camera access requires localhost or HTTPS. Run server with --https when connecting from a mobile phone."
      );
      return false;
    }
    stopHardwareCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 800 },
          height: { ideal: 600 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        await videoElRef.current.play();
      }
      setCameraPreviewOn(true);
      setAnnotatedB64("");
      setFpsText("Lens Ready");
      return true;
    } catch (err) {
      alert("Camera permission error: " + err.message);
      return false;
    }
  };

  const handleFacingChange = async (newFacing) => {
    setFacingMode(newFacing);
    if (cameraPreviewOn && !isTrackingLive) {
      await openCameraPreview(newFacing);
    }
  };

  const startLiveAiTracking = async () => {
    if (!streamRef.current) {
      const ok = await openCameraPreview(facingMode);
      if (!ok) return;
    }
    resetMetrics();

    const fd = new FormData();
    fd.append("environment", environment);
    fd.append("spoiled_threshold", String(thresholdRef.current));

    const resp = await fetch("/api/live/start", { method: "POST", body: fd });
    if (!resp.ok) {
      alert("Failed to initialize live tracking session.");
      return;
    }
    const data = await resp.json();
    liveIdRef.current = data.live_id;
    trackingActiveRef.current = true;
    setIsTrackingLive(true);
    lastFrameTimeRef.current = performance.now();
    pumpCameraFrame();
  };

  const pumpCameraFrame = () => {
    if (!trackingActiveRef.current || !liveIdRef.current || !videoElRef.current || !canvasRef.current) {
      return;
    }
    const video = videoElRef.current;
    const canvas = canvasRef.current;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const targetW = Math.min(720, vw);
    const targetH = Math.round((vh / vw) * targetW);
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, targetW, targetH);

    canvas.toBlob(
      async (blob) => {
        if (!blob || !trackingActiveRef.current) return;
        const fd = new FormData();
        fd.append("live_id", liveIdRef.current);
        fd.append("spoiled_threshold", String(thresholdRef.current));
        fd.append("frame", blob, "frame.jpg");

        try {
          const res = await fetch("/api/live/frame", { method: "POST", body: fd });
          if (res.ok && trackingActiveRef.current) {
            const payload = await res.json();
            const now = performance.now();
            const fps = (1000 / Math.max(now - lastFrameTimeRef.current, 1)).toFixed(1);
            lastFrameTimeRef.current = now;

            setAnnotatedB64(payload.annotated_jpeg);
            setCounts(payload.counts);
            setTotalCount(payload.total_count);
            if (payload.recent_crops) setRecentCrops(payload.recent_crops);
            pushTimelinePoint(payload.total_count);
            setFpsText(`${fps} FPS / F${payload.frames_processed}`);
          }
        } catch (_err) {
          // Continue on transient frame drop
        }

        if (trackingActiveRef.current) {
          requestAnimationFrame(pumpCameraFrame);
        }
      },
      "image/jpeg",
      0.8
    );
  };

  const stopLiveAndGenerateReport = async () => {
    const activeId = liveIdRef.current;
    liveIdRef.current = null;
    stopHardwareCamera();
    if (!activeId) return;

    setFpsText("Saving...");
    const fd = new FormData();
    fd.append("live_id", activeId);
    const resp = await fetch("/api/live/stop", { method: "POST", body: fd });
    if (resp.ok) {
      const report = await resp.json();
      setLatestReport(report);
      setCounts(report.counts);
      setTotalCount(report.total_count);
      setFpsText(`Report #${report.session_id}`);
      onReportGenerated(report);
    }
  };

  // -------------------------------------------------------------------------
  // Mode 2: Uploaded Video Live Stream
  // -------------------------------------------------------------------------
  const startVideoStream = async () => {
    if (!videoFile) {
      alert("Choose a video file first.");
      return;
    }
    resetMetrics();
    setIsVideoStreaming(true);
    setVideoProgress(0);
    setFpsText("Uploading...");

    const fd = new FormData();
    fd.append("environment", environment);
    fd.append("spoiled_threshold", String(threshold));
    fd.append("video_file", videoFile);

    const res = await fetch("/api/video/upload", { method: "POST", body: fd });
    if (!res.ok) {
      alert("Video upload failed.");
      setIsVideoStreaming(false);
      setFpsText("Idle");
      return;
    }
    const { job_id } = await res.json();
    videoJobIdRef.current = job_id;

    const es = new EventSource(`/api/video/stream/${job_id}`);
    eventSourceRef.current = es;

    es.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "frame") {
        setAnnotatedB64(msg.annotated_jpeg);
        setCounts(msg.counts);
        setTotalCount(msg.total_count);
        setVideoProgress(msg.progress);
        if (msg.recent_crops) setRecentCrops(msg.recent_crops);
        pushTimelinePoint(msg.total_count);
        setFpsText(`${msg.progress}%`);
      } else if (msg.type === "complete") {
        es.close();
        eventSourceRef.current = null;
        videoJobIdRef.current = null;
        setIsVideoStreaming(false);
        setVideoProgress(100);
        setLatestReport(msg.report);
        setCounts(msg.report.counts);
        setTotalCount(msg.report.total_count);
        setFpsText(`Report #${msg.report.session_id}`);
        onReportGenerated(msg.report);
      }
    };

    es.onerror = () => {
      es.close();
      eventSourceRef.current = null;
      setIsVideoStreaming(false);
      setFpsText("Stopped");
    };
  };

  const stopVideoStreamEarly = async () => {
    if (!videoJobIdRef.current) return;
    await fetch(`/api/video/stop/${videoJobIdRef.current}`, { method: "POST" });
  };

  // -------------------------------------------------------------------------
  // Mode 3: Still Photo & Grad-CAM
  // -------------------------------------------------------------------------
  const analyzePhoto = async () => {
    if (!photoFile) {
      alert("Choose a photo file first.");
      return;
    }
    resetMetrics();
    setIsPhotoLoading(true);
    setPhotoViewMode("boxes");
    setFpsText("Grading...");

    const fd = new FormData();
    fd.append("environment", environment);
    fd.append("spoiled_threshold", String(threshold));
    fd.append("photo_file", photoFile);

    const res = await fetch("/api/photo/analyze", { method: "POST", body: fd });
    setIsPhotoLoading(false);
    if (!res.ok) {
      alert("Photo inspection failed.");
      setFpsText("Idle");
      return;
    }
    const data = await res.json();
    setAnnotatedB64(data.annotated_jpeg);
    setGradcamB64(data.gradcam_jpeg || "");
    if (data.recent_crops) setRecentCrops(data.recent_crops);
    setCounts(data.report.counts);
    setTotalCount(data.report.total_count);
    pushTimelinePoint(data.report.total_count);
    setLatestReport(data.report);
    setFpsText(`Report #${data.report.session_id}`);
    onReportGenerated(data.report);
  };

  const switchModeSafe = (target) => {
    if (isTrackingLive || isVideoStreaming) {
      alert("Stop the active scan before switching modes.");
      return;
    }
    if (cameraPreviewOn && target !== "live") {
      stopHardwareCamera();
    }
    onModeChange(target);
  };

  const pieData = [
    { name: "Unripe", value: counts.unripe, color: TONES.unripe },
    { name: "Ripe", value: counts.ripe, color: TONES.ripe },
    { name: "Overripe", value: counts.overripe, color: TONES.overripe },
    { name: "Spoiled", value: counts.spoiled, color: TONES.spoiled },
  ].filter((d) => d.value > 0);

  return (
    <div className="grid xl:grid-cols-12 gap-5 items-start">
      {/* Left 8 Columns: Unified Toolbar + Clean Optical Viewport + Crop Tray */}
      <div className="xl:col-span-8 space-y-4">
        <div className="surface-card p-4 sm:p-5 space-y-4">
          {/* Unified Single-Row Precision Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Segmented Mode Pill */}
            <div className="inline-flex p-1 rounded-xl surface-subtle">
              {[
                { id: "live", label: "Live", icon: Camera },
                { id: "video", label: "Video", icon: Film },
                { id: "photo", label: "Photo", icon: ImageIcon },
              ].map((t) => {
                const Icon = t.icon;
                const active = mode === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => switchModeSafe(t.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                      active
                        ? "bg-white dark:bg-carbon-800 text-zinc-900 dark:text-white shadow-xs"
                        : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Environment & Threshold Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium surface-subtle focus:outline-none"
              >
                <option value="Farm / On-Vine">On-Vine (Farm)</option>
                <option value="Harvested Batch">Harvested Batch</option>
              </select>

              <div className="flex items-center gap-2 px-3 py-1.5 surface-subtle text-xs">
                <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                <span className="text-zinc-500 dark:text-zinc-400">Thresh</span>
                <span className="font-mono font-semibold w-8">{threshold.toFixed(2)}</span>
                <input
                  type="range"
                  min="0.20"
                  max="0.80"
                  step="0.05"
                  value={threshold}
                  onChange={(e) => setThreshold(parseFloat(e.target.value))}
                  className="w-20 accent-zinc-900 dark:accent-zinc-200"
                />
              </div>
            </div>
          </div>

          {/* Mode Action Strip */}
          {mode === "live" && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06]">
              <select
                value={facingMode}
                onChange={(e) => handleFacingChange(e.target.value)}
                disabled={isTrackingLive}
                className="px-3 py-2 rounded-xl text-xs font-medium surface-subtle focus:outline-none"
              >
                <option value="environment">Mobile Back Lens (Environment)</option>
                <option value="user">Laptop Webcam / Front Lens</option>
              </select>

              <div className="flex items-center gap-2">
                {!cameraPreviewOn && !isTrackingLive && (
                  <button
                    type="button"
                    onClick={() => openCameraPreview(facingMode)}
                    className="px-3.5 py-2 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Aim Camera</span>
                  </button>
                )}

                {!isTrackingLive ? (
                  <button
                    type="button"
                    onClick={startLiveAiTracking}
                    className="px-4 py-2 btn-primary-clean text-xs inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Tracking</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLiveAndGenerateReport}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center gap-1.5 transition"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop &amp; Save Report</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === "video" && (
            <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06]">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <label className="flex-1 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-zinc-300 dark:border-white/15 hover:border-zinc-500 dark:hover:border-white/30 surface-subtle flex items-center gap-2.5 transition">
                  <Upload className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span className="text-xs truncate text-zinc-600 dark:text-zinc-300">
                    {videoFile
                      ? `${videoFile.name} (${(videoFile.size / (1024 * 1024)).toFixed(1)} MB)`
                      : "Select or drop video file (.mp4, .mov, .avi, .webm)"}
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && setVideoFile(e.target.files[0])}
                  />
                </label>

                {!isVideoStreaming ? (
                  <button
                    type="button"
                    onClick={startVideoStream}
                    className="px-4 py-2.5 btn-primary-clean text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Play &amp; Count</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVideoStreamEarly}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center justify-center gap-1.5 shrink-0 transition"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop &amp; Save</span>
                  </button>
                )}
              </div>

              {(isVideoStreaming || videoProgress > 0) && (
                <div className="h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-zinc-900 dark:bg-zinc-200 transition-all duration-200"
                    style={{ width: `${videoProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {mode === "photo" && (
            <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06]">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <label className="flex-1 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-zinc-300 dark:border-white/15 hover:border-zinc-500 dark:hover:border-white/30 surface-subtle flex items-center gap-2.5 transition">
                  <Upload className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span className="text-xs truncate text-zinc-600 dark:text-zinc-300">
                    {photoFile
                      ? `${photoFile.name} (${(photoFile.size / 1024).toFixed(0)} KB)`
                      : "Select or drop tomato photo (.jpg, .png, .webp)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && setPhotoFile(e.target.files[0])}
                  />
                </label>

                <button
                  type="button"
                  disabled={isPhotoLoading}
                  onClick={analyzePhoto}
                  className="px-4 py-2.5 btn-primary-clean text-xs shrink-0"
                >
                  {isPhotoLoading ? "Grading..." : "Analyze Photo"}
                </button>
              </div>

              {gradcamB64 && (
                <div className="flex items-center gap-1.5">
                  {[
                    { id: "boxes", label: "Detections" },
                    { id: "gradcam", label: "Grad-CAM" },
                    { id: "split", label: "Side-by-Side" },
                  ].map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setPhotoViewMode(v.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                        photoViewMode === v.id
                          ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                          : "surface-subtle text-zinc-500"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Optical Cinema Viewport */}
          <div className="relative rounded-xl overflow-hidden bg-carbon-950 border border-zinc-800/80 min-h-[390px] sm:min-h-[450px] flex items-center justify-center">
            <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
              <div className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/10 text-[10px] font-mono uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isTrackingLive || isVideoStreaming
                      ? "bg-rose-500 animate-pulse"
                      : cameraPreviewOn
                      ? "bg-emerald-400"
                      : "bg-zinc-500"
                  }`}
                />
                <span>
                  {isTrackingLive
                    ? "LIVE TRACKING"
                    : isVideoStreaming
                    ? "VIDEO STREAM"
                    : cameraPreviewOn
                    ? "OPTICAL AIM"
                    : "STANDBY"}
                </span>
              </div>

              <div className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/10 text-[10px] font-mono text-zinc-300">
                {fpsText}
              </div>
            </div>

            <video
              ref={videoElRef}
              playsInline
              muted
              className={`max-h-[510px] w-full object-contain ${
                cameraPreviewOn && !isTrackingLive ? "block" : "hidden"
              }`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {annotatedB64 && !(cameraPreviewOn && !isTrackingLive) ? (
              mode === "photo" && gradcamB64 && photoViewMode === "split" ? (
                <div className="grid sm:grid-cols-2 gap-2 p-3 w-full">
                  <img
                    src={`data:image/jpeg;base64,${annotatedB64}`}
                    alt="Detections"
                    className="w-full max-h-[440px] object-contain rounded-lg"
                  />
                  <img
                    src={`data:image/jpeg;base64,${gradcamB64}`}
                    alt="Grad-CAM"
                    className="w-full max-h-[440px] object-contain rounded-lg"
                  />
                </div>
              ) : (
                <img
                  src={`data:image/jpeg;base64,${
                    mode === "photo" && photoViewMode === "gradcam" && gradcamB64
                      ? gradcamB64
                      : annotatedB64
                  }`}
                  alt="Annotated stream"
                  className="max-h-[510px] w-full object-contain"
                />
              )
            ) : (
              !cameraPreviewOn && (
                <div className="text-center px-6 py-12 max-w-xs space-y-1.5">
                  <Camera className="w-7 h-7 text-zinc-600 mx-auto stroke-[1.5]" />
                  <div className="text-xs font-medium text-zinc-400">Optical Viewport</div>
                  <div className="text-[11px] text-zinc-600">
                    {mode === "live"
                      ? "Aim lens or start live tracking above"
                      : mode === "video"
                      ? "Drop a recorded video clip above"
                      : "Drop a photo above to inspect"}
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {/* Clean Monochrome Cropped Thumbnails Tray */}
        <div className="surface-card p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Tracked Fruit Captures
            </span>
            <span className="text-[11px] text-zinc-400 num-mono">
              {recentCrops.length} recent
            </span>
          </div>

          {recentCrops.length === 0 ? (
            <div className="py-3 text-center text-xs text-zinc-400 dark:text-zinc-600">
              Cropped fruit thumbnails appear here during active tracking
            </div>
          ) : (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              {recentCrops.map((crop) => (
                <div
                  key={`${crop.track_id}-${crop.class_name}`}
                  className="shrink-0 w-20 p-1.5 surface-subtle text-center"
                >
                  {crop.thumb_jpeg && (
                    <img
                      src={`data:image/jpeg;base64,${crop.thumb_jpeg}`}
                      alt={`#${crop.track_id}`}
                      className="w-14 h-14 mx-auto rounded-lg object-cover mb-1"
                    />
                  )}
                  <div className="text-[10px] font-mono text-zinc-400">#{crop.track_id}</div>
                  <div className="flex items-center justify-center gap-1 text-[10px] font-medium capitalize truncate">
                    <span className={`w-1.5 h-1.5 rounded-full ${DOTS[crop.class_name] || "bg-zinc-400"}`} />
                    <span>{crop.class_name}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right 4 Columns: Quiet Telemetry Panel */}
      <div className="xl:col-span-4 space-y-4">
        <div className="surface-card p-5 space-y-5">
          {/* Hero Total Count + Thin Ring Donut */}
          <div className="flex items-center justify-between pb-4 border-b border-zinc-200/70 dark:border-white/[0.06]">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Unique Tomatoes</div>
              <div className="text-4xl font-semibold tracking-tight num-mono mt-1">
                {totalCount}
              </div>
              <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
                ByteTrack deduplicated
              </div>
            </div>

            <div className="w-20 h-20">
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      innerRadius={26}
                      outerRadius={36}
                      paddingAngle={2}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="w-full h-full rounded-full border-2 border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-[10px] text-zinc-400 num-mono">
                  0
                </div>
              )}
            </div>
          </div>

          {/* 4 Minimalist Category Rows with Thin 3px Hairlines */}
          <div className="space-y-3.5 num-mono">
            {[
              { key: "unripe", label: "Unripe", line: "bg-emerald-400" },
              { key: "ripe", label: "Ripe", line: "bg-rose-500" },
              { key: "overripe", label: "Overripe", line: "bg-amber-400" },
              { key: "spoiled", label: "Spoiled", line: "bg-violet-400" },
            ].map((cat) => {
              const val = counts[cat.key] || 0;
              const pct = totalCount > 0 ? ((val / totalCount) * 100).toFixed(1) : "0.0";
              return (
                <div key={cat.key}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="flex items-center gap-2 font-medium">
                      <span className={`w-1.5 h-1.5 rounded-full ${cat.line}`} />
                      {cat.label}
                    </span>
                    <span>
                      <strong className="font-semibold">{val}</strong>{" "}
                      <span className="text-zinc-400">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-[3px] rounded-full bg-zinc-200/80 dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className={`h-full ${cat.line} transition-all duration-200`}
                      style={{ width: `${totalCount > 0 ? (val / totalCount) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Instant Report Action Bar */}
          {latestReport && (
            <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] flex items-center gap-2">
              <button
                onClick={() => onReportGenerated(latestReport)}
                className="flex-1 py-2 btn-secondary-clean text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Report</span>
              </button>
              <a
                href={latestReport.pdf_download_url}
                className="flex-1 py-2 btn-primary-clean text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>A4 PDF</span>
              </a>
            </div>
          )}
        </div>

        {/* Minimalist Monochrome Count Velocity Curve */}
        <div className="surface-card p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Count Velocity
            </span>
            <span className="text-[11px] text-zinc-400 num-mono">Live frames</span>
          </div>

          <div className="h-36">
            {timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline}>
                  <defs>
                    <linearGradient id="cleanCurve" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a1a1aa" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#a1a1aa" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="t" hide />
                  <YAxis stroke="#71717a" fontSize={10} allowDecimals={false} tickLine={false} axisLine={false} width={24} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111114",
                      borderColor: "rgba(255,255,255,0.08)",
                      borderRadius: "10px",
                      fontSize: "11px",
                      color: "#f4f4f5",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="Total"
                    stroke="#e4e4e7"
                    strokeWidth={1.6}
                    fill="url(#cleanCurve)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-zinc-400 dark:text-zinc-600">
                Awaiting active stream
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

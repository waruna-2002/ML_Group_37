import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Download,
  Eye,
  Film,
  Image as ImageIcon,
  Play,
  Sliders,
  Sparkles,
  Square,
  UploadCloud,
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

const COLORS = {
  unripe: "#10b981",
  ripe: "#f97316",
  overripe: "#f59e0b",
  spoiled: "#a855f7",
};

const BADGE_STYLES = {
  unripe: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
  ripe: "bg-orange-500/15 text-orange-400 border-orange-500/40",
  overripe: "bg-amber-500/15 text-amber-400 border-amber-500/40",
  spoiled: "bg-purple-500/15 text-purple-400 border-purple-500/40",
};

// AI Vision Studio supporting pre-scan camera aiming, video live streaming, photo Grad-CAM,
// cropped tomato thumbnail feed, and live Recharts donut + time-series graphs.
export default function VisionStudioView({
  mode = "live",
  onModeChange,
  defaultThreshold = 0.35,
  onReportGenerated,
}) {
  const [environment, setEnvironment] = useState("Farm / On-Vine");
  const [threshold, setThreshold] = useState(defaultThreshold);
  const [facingMode, setFacingMode] = useState("environment");

  // Camera & active session states
  const [cameraPreviewOn, setCameraPreviewOn] = useState(false);
  const [isTrackingLive, setIsTrackingLive] = useState(false);
  const [isVideoStreaming, setIsVideoStreaming] = useState(false);
  const [isPhotoLoading, setIsPhotoLoading] = useState(false);

  // Visual output & live metrics states
  const [annotatedB64, setAnnotatedB64] = useState("");
  const [gradcamB64, setGradcamB64] = useState("");
  const [photoViewMode, setPhotoViewMode] = useState("boxes"); // boxes | gradcam | split
  const [counts, setCounts] = useState({ unripe: 0, ripe: 0, overripe: 0, spoiled: 0 });
  const [totalCount, setTotalCount] = useState(0);
  const [recentCrops, setRecentCrops] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [fpsText, setFpsText] = useState("Standby");
  const [videoProgress, setVideoProgress] = useState(0);
  const [statusBanner, setStatusBanner] = useState(
    "Aim camera or drop media to start automated tomato counting and 4-stage grading."
  );
  const [latestReport, setLatestReport] = useState(null);

  // Selected files for Video and Photo tabs
  const [videoFile, setVideoFile] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);

  // Refs for low-latency camera frame loop and SSE connection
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

  // Clean up hardware camera tracks and EventSource on unmount
  useEffect(() => {
    return () => {
      stopHardwareCamera();
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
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

  const pushTimelinePoint = (newTotal, newCounts) => {
    stepCounterRef.current += 1;
    const step = stepCounterRef.current;
    setTimeline((prev) => {
      const next = [
        ...prev,
        {
          t: `F${step}`,
          Total: newTotal,
          Ripe: newCounts.ripe || 0,
          Spoiled: newCounts.spoiled || 0,
        },
      ];
      return next.slice(-28);
    });
  };

  // -------------------------------------------------------------------------
  // Mode 1: Pre-Scan Camera Preview + Live ByteTrack AI Scanning
  // -------------------------------------------------------------------------
  const stopHardwareCamera = () => {
    trackingActiveRef.current = false;
    setIsTrackingLive(false);
    setCameraPreviewOn(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
  };

  const openCameraPreview = async (requestedFacing = facingMode) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert(
        "Browser blocked camera access on insecure HTTP. Run server with --https when connecting from a mobile phone over Wi-Fi."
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
      setFpsText("Lens Preview Ready");
      setStatusBanner("Camera preview active. Aim at tomato plants or crate, then click Start AI Tracking.");
      return true;
    } catch (err) {
      alert("Could not open camera lens: " + err.message);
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
      alert("Failed to initialize live ByteTrack session.");
      return;
    }
    const data = await resp.json();
    liveIdRef.current = data.live_id;
    trackingActiveRef.current = true;
    setIsTrackingLive(true);
    lastFrameTimeRef.current = performance.now();
    setStatusBanner("Live ByteTrack AI active. Pan steadily in one direction to avoid recounting.");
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
            pushTimelinePoint(payload.total_count, payload.counts);
            setFpsText(`${fps} FPS | Frame #${payload.frames_processed}`);
          }
        } catch (_err) {
          // Ignore transient Wi-Fi packet drop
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

    setFpsText("Compiling PDF...");
    setStatusBanner("Finalizing deduplicated counts and generating single-page A4 PDF report...");

    const fd = new FormData();
    fd.append("live_id", activeId);
    const resp = await fetch("/api/live/stop", { method: "POST", body: fd });
    if (resp.ok) {
      const report = await resp.json();
      setLatestReport(report);
      setCounts(report.counts);
      setTotalCount(report.total_count);
      setFpsText(`Saved #${report.session_id}`);
      setStatusBanner(`Live scan #${report.session_id} saved (${report.total_count} unique tomatoes).`);
      onReportGenerated(report);
    }
  };

  // -------------------------------------------------------------------------
  // Mode 2: Uploaded Video Live Frame-by-Frame Stream
  // -------------------------------------------------------------------------
  const startVideoStream = async () => {
    if (!videoFile) {
      alert("Select or drop a recorded tomato video clip first.");
      return;
    }
    resetMetrics();
    setIsVideoStreaming(true);
    setVideoProgress(0);
    setFpsText("Uploading...");
    setStatusBanner("Uploading video clip for frame-synchronized ByteTrack streaming...");

    const fd = new FormData();
    fd.append("environment", environment);
    fd.append("spoiled_threshold", String(threshold));
    fd.append("video_file", videoFile);

    const res = await fetch("/api/video/upload", { method: "POST", body: fd });
    if (!res.ok) {
      alert("Could not upload video clip.");
      setIsVideoStreaming(false);
      setFpsText("Standby");
      return;
    }
    const { job_id } = await res.json();
    videoJobIdRef.current = job_id;
    setStatusBanner("Streaming live annotated playback and counting unique tomatoes...");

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
        pushTimelinePoint(msg.total_count, msg.counts);
        setFpsText(`Streaming ${msg.progress}%`);
      } else if (msg.type === "complete") {
        es.close();
        eventSourceRef.current = null;
        videoJobIdRef.current = null;
        setIsVideoStreaming(false);
        setVideoProgress(100);
        setLatestReport(msg.report);
        setCounts(msg.report.counts);
        setTotalCount(msg.report.total_count);
        setFpsText(`Completed #${msg.report.session_id}`);
        setStatusBanner(`Video stream complete. Single-page PDF report #${msg.report.session_id} ready.`);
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
    setStatusBanner("Stopping video stream and building PDF report...");
    await fetch(`/api/video/stop/${videoJobIdRef.current}`, { method: "POST" });
  };

  // -------------------------------------------------------------------------
  // Mode 3: Still Photo Inspection & Grad-CAM Split View
  // -------------------------------------------------------------------------
  const analyzePhoto = async () => {
    if (!photoFile) {
      alert("Select or drop a tomato photo first.");
      return;
    }
    resetMetrics();
    setIsPhotoLoading(true);
    setPhotoViewMode("boxes");
    setFpsText("Analyzing...");
    setStatusBanner("Running detection, 4-stage grading, and report compilation...");

    const fd = new FormData();
    fd.append("environment", environment);
    fd.append("spoiled_threshold", String(threshold));
    fd.append("photo_file", photoFile);

    const res = await fetch("/api/photo/analyze", { method: "POST", body: fd });
    setIsPhotoLoading(false);
    if (!res.ok) {
      alert("Photo inspection failed.");
      setFpsText("Error");
      return;
    }
    const data = await res.json();
    setAnnotatedB64(data.annotated_jpeg);
    setGradcamB64(data.gradcam_jpeg || "");
    if (data.recent_crops) setRecentCrops(data.recent_crops);
    setCounts(data.report.counts);
    setTotalCount(data.report.total_count);
    pushTimelinePoint(data.report.total_count, data.report.counts);
    setLatestReport(data.report);
    setFpsText(`Graded #${data.report.session_id}`);
    setStatusBanner(`Photo graded (${data.report.total_count} tomatoes). Single-page PDF ready.`);
    onReportGenerated(data.report);
  };

  const switchModeSafe = (target) => {
    if (isTrackingLive || isVideoStreaming) {
      alert("Stop the active scan before switching studio tabs.");
      return;
    }
    if (cameraPreviewOn && target !== "live") {
      stopHardwareCamera();
    }
    onModeChange(target);
  };

  const pieData = [
    { name: "Unripe", value: counts.unripe, color: COLORS.unripe },
    { name: "Ripe", value: counts.ripe, color: COLORS.ripe },
    { name: "Overripe", value: counts.overripe, color: COLORS.overripe },
    { name: "Spoiled", value: counts.spoiled, color: COLORS.spoiled },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-5">
      {/* Top Studio Status Banner */}
      <div className="glass-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{statusBanner}</span>
        </div>

        {latestReport && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => onReportGenerated(latestReport)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-200/80 dark:bg-obsidian-800 hover:bg-emerald-500/20 hover:text-emerald-400 inline-flex items-center gap-1.5 transition"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Report Modal</span>
            </button>
            <a
              href={latestReport.pdf_download_url}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </a>
          </div>
        )}
      </div>

      {/* Main 12-Column Studio Grid */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Controls + Cinema Viewport + Live Cropped Thumbnails Strip */}
        <div className="xl:col-span-8 space-y-4">
          <div className="glass-card p-4 sm:p-5 space-y-4">
            {/* Mode Switcher + Global Parameters */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-obsidian-800">
                {[
                  { id: "live", label: "Live Camera", icon: Camera },
                  { id: "video", label: "Video Stream", icon: Film },
                  { id: "photo", label: "Photo & CAM", icon: ImageIcon },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = mode === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => switchModeSafe(t.id)}
                      className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                        active
                          ? "bg-white dark:bg-obsidian-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Environment & Cost-Sensitive Threshold Controls */}
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-obsidian-800 border border-slate-200 dark:border-slate-700 focus:outline-none"
                >
                  <option value="Farm / On-Vine">Farm / On-Vine Plants</option>
                  <option value="Harvested Batch">Harvested Crate / Table</option>
                </select>

                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-obsidian-800 border border-slate-200 dark:border-slate-700">
                  <Sliders className="w-3.5 h-3.5 text-purple-400" />
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                    Spoil Thresh: <strong className="text-purple-400">{threshold.toFixed(2)}</strong>
                  </span>
                  <input
                    type="range"
                    min="0.20"
                    max="0.80"
                    step="0.05"
                    value={threshold}
                    onChange={(e) => setThreshold(parseFloat(e.target.value))}
                    className="w-24 accent-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* Mode-Specific Action Toolbar */}
            {mode === "live" && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={facingMode}
                  onChange={(e) => handleFacingChange(e.target.value)}
                  disabled={isTrackingLive}
                  className="px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-obsidian-800 border border-slate-200 dark:border-slate-700 focus:outline-none"
                >
                  <option value="environment">Mobile Back Camera (Farm Lens)</option>
                  <option value="user">Laptop Webcam / Front Lens</option>
                </select>

                <div className="flex flex-wrap items-center gap-2.5">
                  {!cameraPreviewOn && !isTrackingLive && (
                    <button
                      type="button"
                      onClick={() => openCameraPreview(facingMode)}
                      className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-200 dark:bg-obsidian-800 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-2 transition"
                    >
                      <Video className="w-4 h-4 text-emerald-500" />
                      <span>Preview &amp; Aim Camera</span>
                    </button>
                  )}

                  {!isTrackingLive ? (
                    <button
                      type="button"
                      onClick={startLiveAiTracking}
                      className="px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/25 inline-flex items-center gap-2 transition"
                    >
                      <Play className="w-4 h-4" />
                      <span>Start AI Tracking</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopLiveAndGenerateReport}
                      className="px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/25 inline-flex items-center gap-2 transition"
                    >
                      <Square className="w-4 h-4" />
                      <span>Stop &amp; Generate PDF Report</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {mode === "video" && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <label className="flex-1 cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 bg-slate-50/70 dark:bg-obsidian-800/50 px-4 py-3 flex items-center gap-3 transition">
                    <UploadCloud className="w-5 h-5 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {videoFile
                          ? `${videoFile.name} (${(videoFile.size / (1024 * 1024)).toFixed(2)} MB)`
                          : "Drop recorded farm or sorting video (.mp4, .mov, .avi, .webm)"}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Streams live frame-by-frame with ByteTrack deduplicated counters
                      </div>
                    </div>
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
                      className="px-5 py-3 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/25 inline-flex items-center justify-center gap-2 shrink-0 transition"
                    >
                      <Play className="w-4 h-4" />
                      <span>Play &amp; Count Live</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopVideoStreamEarly}
                      className="px-5 py-3 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/25 inline-flex items-center justify-center gap-2 shrink-0 transition"
                    >
                      <Square className="w-4 h-4" />
                      <span>Stop &amp; Build PDF</span>
                    </button>
                  )}
                </div>

                {(isVideoStreaming || videoProgress > 0) && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-400">
                      <span>Live Stream Playback</span>
                      <span>{videoProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-obsidian-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-200"
                        style={{ width: `${videoProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {mode === "photo" && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <label className="flex-1 cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 bg-slate-50/70 dark:bg-obsidian-800/50 px-4 py-3 flex items-center gap-3 transition">
                  <UploadCloud className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">
                      {photoFile
                        ? `${photoFile.name} (${(photoFile.size / 1024).toFixed(0)} KB)`
                        : "Drop single or batch tomato photo (.jpg, .png, .webp)"}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Supports detection bounding boxes and CNN Grad-CAM visual heatmaps
                    </div>
                  </div>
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
                  className="px-5 py-3 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/25 disabled:opacity-50 shrink-0 transition"
                >
                  {isPhotoLoading ? "Grading Photo..." : "Analyze & Build PDF"}
                </button>
              </div>
            )}

            {/* Grad-CAM View Switcher when heatmap is available */}
            {mode === "photo" && gradcamB64 && (
              <div className="flex items-center gap-2 pt-1">
                {[
                  { id: "boxes", label: "Bounding Boxes" },
                  { id: "gradcam", label: "Grad-CAM Heatmap" },
                  { id: "split", label: "Side-by-Side Compare" },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setPhotoViewMode(v.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      photoViewMode === v.id
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200/70 dark:bg-obsidian-800 text-slate-500 dark:text-slate-300"
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}

            {/* Cinema AI Viewport */}
            <div className="relative rounded-2xl overflow-hidden bg-obsidian-950 border border-slate-800 min-h-[380px] sm:min-h-[430px] flex items-center justify-center">
              {/* Floating HUD Status Pills */}
              <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
                <div className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-bold text-slate-100 flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isTrackingLive || isVideoStreaming
                        ? "bg-rose-500 animate-ping"
                        : cameraPreviewOn
                        ? "bg-emerald-400"
                        : "bg-slate-500"
                    }`}
                  />
                  <span>
                    {isTrackingLive
                      ? "LIVE BYTETRACK AI"
                      : isVideoStreaming
                      ? "VIDEO STREAM AI"
                      : cameraPreviewOn
                      ? "CAMERA AIM PREVIEW"
                      : "VISION VIEWPORT"}
                  </span>
                </div>

                <div className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-mono text-emerald-300">
                  {fpsText}
                </div>
              </div>

              {/* Raw Camera Video Element (visible during Pre-Scan Aiming, hidden once AI overlay renders) */}
              <video
                ref={videoElRef}
                playsInline
                muted
                className={`max-h-[500px] w-full object-contain ${
                  cameraPreviewOn && !isTrackingLive ? "block" : "hidden"
                }`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {/* Annotated AI Output Image or Side-by-Side Grad-CAM */}
              {annotatedB64 && !(cameraPreviewOn && !isTrackingLive) ? (
                mode === "photo" && gradcamB64 && photoViewMode === "split" ? (
                  <div className="grid sm:grid-cols-2 gap-2 p-3 w-full">
                    <img
                      src={`data:image/jpeg;base64,${annotatedB64}`}
                      alt="Detection boxes"
                      className="w-full max-h-[440px] object-contain rounded-xl"
                    />
                    <img
                      src={`data:image/jpeg;base64,${gradcamB64}`}
                      alt="Grad-CAM focus"
                      className="w-full max-h-[440px] object-contain rounded-xl"
                    />
                  </div>
                ) : (
                  <img
                    src={`data:image/jpeg;base64,${
                      mode === "photo" && photoViewMode === "gradcam" && gradcamB64
                        ? gradcamB64
                        : annotatedB64
                    }`}
                    alt="Annotated tomato vision stream"
                    className="max-h-[500px] w-full object-contain"
                  />
                )
              ) : (
                !cameraPreviewOn && (
                  <div className="text-center px-6 py-12 max-w-sm space-y-2">
                    <Camera className="w-10 h-10 text-slate-600 mx-auto" />
                    <div className="text-sm font-bold text-slate-300">
                      AI Vision Viewport Ready
                    </div>
                    <div className="text-xs text-slate-500">
                      {mode === "live"
                        ? "Click Preview & Aim Camera to check your lens framing, or Start AI Tracking immediately."
                        : mode === "video"
                        ? "Drop a recorded tomato video above and click Play & Count Live."
                        : "Drop a tomato photo above to run detection, grading, and Grad-CAM."}
                    </div>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Live Detected Tomato Cropped Thumbnails Strip */}
          <div className="glass-card p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Detected Fruit Thumbnails
              </div>
              <div className="text-[11px] text-slate-500">
                {recentCrops.length > 0
                  ? `Latest ${recentCrops.length} unique tracked fruit`
                  : "Cropped fruit detections appear here live"}
              </div>
            </div>

            {recentCrops.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No tracked tomato crops captured in current session yet.
              </div>
            ) : (
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {recentCrops.map((crop) => (
                  <div
                    key={`${crop.track_id}-${crop.class_name}`}
                    className="shrink-0 w-24 p-2 rounded-xl bg-slate-100 dark:bg-obsidian-800/90 border border-slate-200 dark:border-slate-700/80 text-center"
                  >
                    {crop.thumb_jpeg && (
                      <img
                        src={`data:image/jpeg;base64,${crop.thumb_jpeg}`}
                        alt={`Tomato #${crop.track_id}`}
                        className="w-16 h-16 mx-auto rounded-lg object-cover mb-1.5 border border-black/20"
                      />
                    )}
                    <div className="text-[11px] font-extrabold">#{crop.track_id}</div>
                    <div
                      className={`mt-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold capitalize border ${
                        BADGE_STYLES[crop.class_name] || ""
                      }`}
                    >
                      {crop.class_name} {Math.round((crop.confidence || 0) * 100)}%
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Columns: Hero Count + Live Recharts Donut + Category Bars + Live Area Graph */}
        <div className="xl:col-span-4 space-y-4">
          {/* Hero Total & Animated Recharts Donut */}
          <div className="glass-card p-5 space-y-5">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-900 via-obsidian-900 to-obsidian-950 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Total Unique Tomatoes
                </div>
                <div className="text-4xl font-extrabold mt-1">{totalCount}</div>
                <div className="text-[11px] text-slate-300 mt-1">
                  ByteTrack ID Deduplicated
                </div>
              </div>

              <div className="w-24 h-24">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        innerRadius={26}
                        outerRadius={42}
                        paddingAngle={3}
                        isAnimationActive={false}
                      >
                        {pieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="w-full h-full rounded-full border-4 border-white/10 flex items-center justify-center text-[10px] text-slate-400">
                    0%
                  </div>
                )}
              </div>
            </div>

            {/* 4 Category Progress Rows */}
            <div className="space-y-3.5">
              {[
                { key: "unripe", label: "Unripe", sub: "Hold on Vine", bar: "bg-emerald-500" },
                { key: "ripe", label: "Ripe", sub: "Market Grade A", bar: "bg-orange-500" },
                { key: "overripe", label: "Overripe", sub: "Urgent Sale", bar: "bg-amber-500" },
                { key: "spoiled", label: "Spoiled", sub: "Quality Reject", bar: "bg-purple-500" },
              ].map((cat) => {
                const val = counts[cat.key] || 0;
                const pct = totalCount > 0 ? ((val / totalCount) * 100).toFixed(1) : "0.0";
                return (
                  <div key={cat.key}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${cat.bar}`} />
                        <span className="font-bold">{cat.label}</span>
                        <span className="text-[11px] text-slate-400">({cat.sub})</span>
                      </div>
                      <span className="font-bold">
                        {val} <span className="text-slate-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-obsidian-800 overflow-hidden">
                      <div
                        className={`h-full ${cat.bar} transition-all duration-200`}
                        style={{ width: `${totalCount > 0 ? (val / totalCount) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Time-Series Cumulative Count Area Chart */}
          <div className="glass-card p-5">
            <div className="mb-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Cumulative Count Velocity
              </div>
              <div className="text-[11px] text-slate-500">
                Real-time unique fruit accumulation across frames
              </div>
            </div>

            <div className="h-44">
              {timeline.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeline}>
                    <defs>
                      <linearGradient id="totGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="t" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={10} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "10px",
                        fontSize: "11px",
                        color: "#f8fafc",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="Total"
                      stroke="#10b981"
                      strokeWidth={2}
                      fill="url(#totGrad)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Start live or video scan to plot real-time curve
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

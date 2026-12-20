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
  unripe: "#4D7B73",
  ripe: "#8FB8AE",
  overripe: "#C89B54",
  spoiled: "#C2646E",
};

const DOTS = {
  unripe: "bg-fern-600",
  ripe: "bg-fern-400",
  overripe: "bg-[#C89B54]",
  spoiled: "bg-[#C2646E]",
};

// Midnight Fern frosted-glass Vision Studio with human-friendly labels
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
  const [fpsText, setFpsText] = useState("Ready");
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

  // Mode 1: Live Camera Preview & Real-Time Counting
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
        "Camera access requires localhost or HTTPS. Start server with --https when connecting from a phone."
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
      setFpsText("Camera Ready");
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
      alert("Failed to start live camera scan.");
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
            setFpsText(`${fps} FPS`);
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

    setFpsText("Building PDF...");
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

  // Mode 2: Uploaded Video Live Playback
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
      setFpsText("Ready");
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

  // Mode 3: Still Photo & Defect Heatmap
  const analyzePhoto = async () => {
    if (!photoFile) {
      alert("Choose a photo file first.");
      return;
    }
    resetMetrics();
    setIsPhotoLoading(true);
    setPhotoViewMode("boxes");
    setFpsText("Scanning...");

    const fd = new FormData();
    fd.append("environment", environment);
    fd.append("spoiled_threshold", String(threshold));
    fd.append("photo_file", photoFile);

    const res = await fetch("/api/photo/analyze", { method: "POST", body: fd });
    setIsPhotoLoading(false);
    if (!res.ok) {
      alert("Photo inspection failed.");
      setFpsText("Ready");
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
      {/* Left 8 Columns: Unified Toolbar + Viewport + Detected Thumbnails */}
      <div className="xl:col-span-8 space-y-4">
        <div className="surface-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl surface-subtle">
              {[
                { id: "live", label: "Live Camera", icon: Camera },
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
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      active
                        ? "bg-fern-800/80 text-fern-100 border border-fern-400/35 shadow-sm"
                        : "text-fern-600 dark:text-fern-400 hover:text-fern-950 dark:hover:text-fern-100 border border-transparent"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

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
                <Sliders className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400" />
                <span className="text-fern-600 dark:text-fern-400">Sensitivity</span>
                <span className="font-mono font-semibold text-fern-900 dark:text-fern-100 w-8">
                  {threshold.toFixed(2)}
                </span>
                <input
                  type="range"
                  min="0.20"
                  max="0.80"
                  step="0.05"
                  value={threshold}
                  onChange={(e) => setThreshold(parseFloat(e.target.value))}
                  className="w-20 accent-fern-400"
                />
              </div>
            </div>
          </div>

          {mode === "live" && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-fern-400/25 dark:border-fern-400/15">
              <select
                value={facingMode}
                onChange={(e) => handleFacingChange(e.target.value)}
                disabled={isTrackingLive}
                className="px-3 py-2 rounded-xl text-xs font-medium surface-subtle focus:outline-none"
              >
                <option value="environment">Phone Back Camera</option>
                <option value="user">Laptop Webcam</option>
              </select>

              <div className="flex items-center gap-2">
                {!cameraPreviewOn && !isTrackingLive && (
                  <button
                    type="button"
                    onClick={() => openCameraPreview(facingMode)}
                    className="px-3.5 py-2 btn-secondary-clean text-xs inline-flex items-center gap-1.5"
                  >
                    <Video className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400" />
                    <span>Preview Camera</span>
                  </button>
                )}

                {!isTrackingLive ? (
                  <button
                    type="button"
                    onClick={startLiveAiTracking}
                    className="px-4 py-2 btn-primary-clean text-xs inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Scan</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLiveAndGenerateReport}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#B34D57] hover:bg-[#C2646E] text-white inline-flex items-center gap-1.5 transition"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop &amp; Create Report</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === "video" && (
            <div className="space-y-2.5 pt-3 border-t border-fern-400/25 dark:border-fern-400/15">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <label className="flex-1 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-fern-400/45 dark:border-fern-400/25 hover:border-fern-400/60 surface-subtle flex items-center gap-2.5 transition">
                  <Upload className="w-4 h-4 text-fern-600 dark:text-fern-400 shrink-0" />
                  <span className="text-xs truncate text-fern-800 dark:text-fern-100">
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
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#B34D57] hover:bg-[#C2646E] text-white inline-flex items-center justify-center gap-1.5 shrink-0 transition"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop &amp; Create Report</span>
                  </button>
                )}
              </div>

              {(isVideoStreaming || videoProgress > 0) && (
                <div className="h-1.5 rounded-full bg-fern-100 dark:bg-fern-950 overflow-hidden">
                  <div
                    className="h-full bg-fern-400 transition-all duration-200"
                    style={{ width: `${videoProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {mode === "photo" && (
            <div className="space-y-2.5 pt-3 border-t border-fern-400/25 dark:border-fern-400/15">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <label className="flex-1 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-fern-400/45 dark:border-fern-400/25 hover:border-fern-400/60 surface-subtle flex items-center gap-2.5 transition">
                  <Upload className="w-4 h-4 text-fern-600 dark:text-fern-400 shrink-0" />
                  <span className="text-xs truncate text-fern-800 dark:text-fern-100">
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
                  {isPhotoLoading ? "Scanning..." : "Analyze Photo"}
                </button>
              </div>

              {gradcamB64 && (
                <div className="flex items-center gap-1.5">
                  {[
                    { id: "boxes", label: "Detections" },
                    { id: "gradcam", label: "Defect Heatmap" },
                    { id: "split", label: "Side-by-Side" },
                  ].map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setPhotoViewMode(v.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                        photoViewMode === v.id
                          ? "bg-fern-100 text-fern-950 font-semibold"
                          : "surface-subtle text-fern-600 dark:text-fern-400"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Cinema Viewport */}
          <div className="relative rounded-xl overflow-hidden bg-fern-950 border border-fern-400/20 min-h-[390px] sm:min-h-[450px] flex items-center justify-center">
            <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
              <div className="px-2.5 py-1 rounded-full bg-fern-950/80 backdrop-blur-md border border-fern-400/20 text-[11px] font-medium text-fern-100 flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isTrackingLive || isVideoStreaming
                      ? "bg-[#C2646E] animate-pulse"
                      : cameraPreviewOn
                      ? "bg-fern-400"
                      : "bg-fern-600"
                  }`}
                />
                <span>
                  {isTrackingLive
                    ? "Live Scan"
                    : isVideoStreaming
                    ? "Playing Video"
                    : cameraPreviewOn
                    ? "Camera Preview"
                    : "Standby"}
                </span>
              </div>

              <div className="px-2.5 py-1 rounded-full bg-fern-950/80 backdrop-blur-md border border-fern-400/20 text-[11px] font-mono text-fern-400">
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
                    alt="Defect heatmap"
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
                <div className="text-center px-6 py-12 max-w-xs space-y-2">
                  <Camera className="w-7 h-7 text-fern-600 mx-auto stroke-[1.6]" />
                  <div className="text-xs font-medium text-fern-100">Camera &amp; Media Stage</div>
                  <div className="text-[11px] text-fern-400/80">
                    {mode === "live"
                      ? "Preview your camera or press Start Scan above"
                      : mode === "video"
                      ? "Select a recorded video file above to play and count"
                      : "Select a tomato photo above to inspect quality"}
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {/* Detected Tomato Thumbnails Strip */}
        {recentCrops.length > 0 && (
          <div className="surface-card p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold">Detected Tomatoes</span>
              <span className="text-[11px] text-fern-600 dark:text-fern-400 num-mono">
                Latest {recentCrops.length}
              </span>
            </div>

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
                  <div className="text-[10px] font-mono text-fern-600 dark:text-fern-400">
                    #{crop.track_id}
                  </div>
                  <div className="flex items-center justify-center gap-1 text-[10px] font-medium capitalize truncate">
                    <span className={`w-1.5 h-1.5 rounded-full ${DOTS[crop.class_name] || "bg-fern-400"}`} />
                    <span>{crop.class_name}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right 4 Columns: Live Count & Ripeness Panel */}
      <div className="xl:col-span-4 space-y-4">
        <div className="surface-card p-5 space-y-5 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-fern-400" />
          <div className="flex items-center justify-between pb-4 border-b border-fern-400/25 dark:border-fern-400/15">
            <div>
              <div className="text-xs font-medium text-fern-600 dark:text-fern-400">
                Unique Tomatoes
              </div>
              <div className="text-4xl font-bold tracking-tight num-mono text-fern-900 dark:text-fern-100 mt-1">
                {totalCount}
              </div>
              <div className="text-[11px] text-fern-600/80 dark:text-fern-400/75 mt-1">
                Unique count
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
                <div className="w-full h-full rounded-full border-2 border-fern-400/30 dark:border-fern-400/20 flex items-center justify-center text-[10px] text-fern-600 dark:text-fern-400 num-mono">
                  0
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3.5 num-mono">
            {[
              { key: "unripe", label: "Unripe", line: "bg-fern-600" },
              { key: "ripe", label: "Ripe", line: "bg-fern-400" },
              { key: "overripe", label: "Overripe", line: "bg-[#C89B54]" },
              { key: "spoiled", label: "Spoiled", line: "bg-[#C2646E]" },
            ].map((cat) => {
              const val = counts[cat.key] || 0;
              const pct = totalCount > 0 ? ((val / totalCount) * 100).toFixed(1) : "0.0";
              return (
                <div key={cat.key}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="flex items-center gap-2 font-medium">
                      <span className={`w-2 h-2 rounded-full ${cat.line}`} />
                      {cat.label}
                    </span>
                    <span>
                      <strong className="font-semibold">{val}</strong>{" "}
                      <span className="text-fern-600 dark:text-fern-400">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-fern-100 dark:bg-fern-950 overflow-hidden">
                    <div
                      className={`h-full ${cat.line} transition-all duration-200`}
                      style={{ width: `${totalCount > 0 ? (val / totalCount) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {latestReport && (
            <div className="pt-3 border-t border-fern-400/25 dark:border-fern-400/15 flex items-center gap-2">
              <button
                onClick={() => onReportGenerated(latestReport)}
                className="flex-1 py-2 btn-secondary-clean text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5 text-fern-600 dark:text-fern-400" />
                <span>View Summary</span>
              </button>
              <a
                href={latestReport.pdf_download_url}
                className="flex-1 py-2 btn-primary-clean text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </a>
            </div>
          )}
        </div>

        {/* Live Count Trend Sparkline */}
        <div className="surface-card p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold">Live Count Trend</span>
            <span className="text-[11px] text-fern-600 dark:text-fern-400 num-mono">Per frame</span>
          </div>

          <div className="h-36">
            {timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline}>
                  <defs>
                    <linearGradient id="fernCurve" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8FB8AE" stopOpacity={0.36} />
                      <stop offset="95%" stopColor="#8FB8AE" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="t" hide />
                  <YAxis
                    stroke="#8FB8AE"
                    fontSize={10}
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    width={24}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0A1412",
                      borderColor: "rgba(143,184,174,0.25)",
                      borderRadius: "10px",
                      fontSize: "11px",
                      color: "#DCEBE6",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="Total"
                    stroke="#8FB8AE"
                    strokeWidth={2}
                    fill="url(#fernCurve)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-fern-600 dark:text-fern-400/80">
                Start a scan to view live count progress
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

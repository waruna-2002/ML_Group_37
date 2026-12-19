// Interactive UI controller for TomatoVision Live Camera, Video Stream, Photo, and SVG Donut (Zero Emojis)

(function () {
  const CLASSES = ["unripe", "ripe", "overripe", "spoiled"];
  const CIRCUMFERENCE = 2 * Math.PI * 32; // r = 32 SVG donut circle

  let currentMode = window.INITIAL_SCAN_MODE || "live";
  let mediaStream = null;
  let liveSessionId = null;
  let liveLoopRunning = false;
  let lastFrameTimestamp = 0;
  let activeVideoJobId = null;
  let activeEventSource = null;
  let lastPhotoB64 = null;
  let lastGradcamB64 = null;

  const envSelect = document.getElementById("environmentSelect");
  const threshInput = document.getElementById("thresholdSlider");
  const threshLabel = document.getElementById("thresholdValue");
  const previewImg = document.getElementById("annotatedPreview");
  const placeholder = document.getElementById("previewPlaceholder");
  const hiddenVideo = document.getElementById("hiddenCameraVideo");
  const hiddenCanvas = document.getElementById("hiddenCaptureCanvas");
  const reportBox = document.getElementById("reportReadyBox");
  const reportSummaryText = document.getElementById("reportSummaryText");
  const downloadPdfBtn = document.getElementById("downloadPdfLink");
  const statusMsg = document.getElementById("scannerStatusText");
  const stageModeLabel = document.getElementById("stageModeLabel");
  const stageRecDot = document.getElementById("stageRecDot");
  const stageFpsBadge = document.getElementById("stageFpsBadge");

  if (threshInput && threshLabel) {
    threshInput.addEventListener("input", function () {
      threshLabel.textContent = parseFloat(threshInput.value).toFixed(2);
    });
  }

  function setStageState(label, isLive, metricsText) {
    if (stageModeLabel) stageModeLabel.textContent = label;
    if (stageRecDot) stageRecDot.classList.toggle("live", Boolean(isLive));
    if (stageFpsBadge) stageFpsBadge.textContent = metricsText || "Idle";
  }

  function setStatus(message) {
    if (statusMsg) statusMsg.textContent = message;
  }

  // Update the 4-segment offline SVG donut chart in real time
  function updateDonutChart(total, counts) {
    let offset = 0;
    CLASSES.forEach(function (cls) {
      const seg = document.getElementById("donut_" + cls);
      if (!seg) return;
      const val = counts && counts[cls] ? counts[cls] : 0;
      const ratio = total > 0 ? val / total : 0;
      const dashLen = ratio * CIRCUMFERENCE;
      seg.setAttribute("stroke-dasharray", dashLen.toFixed(2) + " " + CIRCUMFERENCE.toFixed(2));
      seg.setAttribute("stroke-dashoffset", (-offset).toFixed(2));
      offset += dashLen;
    });
  }

  function updateCounters(total, counts) {
    const totalEl = document.getElementById("countTotal");
    if (totalEl) totalEl.textContent = total;

    CLASSES.forEach(function (cls) {
      const val = counts && counts[cls] ? counts[cls] : 0;
      const pct = total > 0 ? ((val / total) * 100).toFixed(1) : "0.0";
      const numEl = document.getElementById("count_" + cls);
      const barEl = document.getElementById("bar_" + cls);
      if (numEl) numEl.textContent = val + " (" + pct + "%)";
      if (barEl) barEl.style.width = (total > 0 ? (val / total) * 100 : 0) + "%";
    });
    updateDonutChart(total, counts);
  }

  function resetCounters() {
    updateCounters(0, { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 });
    if (reportBox) reportBox.classList.add("hidden");
  }

  function showAnnotatedImage(base64Jpeg) {
    if (!base64Jpeg) return;
    previewImg.src = "data:image/jpeg;base64," + base64Jpeg;
    previewImg.classList.remove("hidden");
    placeholder.classList.add("hidden");
  }

  function showCompletedReport(report) {
    if (!report) return;
    updateCounters(report.total_count, report.counts);
    reportSummaryText.textContent =
      "Session #" +
      report.session_id +
      " (" +
      report.scan_mode +
      " | " +
      report.environment +
      ") saved. Single-page A4 PDF report ready (" +
      report.total_count +
      " tomatoes).";
    downloadPdfBtn.href = report.pdf_download_url;
    reportBox.classList.remove("hidden");
  }

  // Copy Mobile Wi-Fi URL helper button
  window.copyMobileUrl = function (urlText) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(urlText);
      setStatus("Copied mobile URL: " + urlText);
    }
  };

  // Switch active inspection mode tab
  window.switchScanMode = function (mode) {
    if (liveLoopRunning || activeEventSource) {
      alert("Stop the current active scan before switching modes.");
      return;
    }
    currentMode = mode;
    ["live", "video", "photo"].forEach(function (m) {
      const tab = document.getElementById("tabBtn_" + m);
      const panel = document.getElementById("panel_" + m);
      if (tab) tab.classList.toggle("active", m === mode);
      if (panel) panel.classList.toggle("hidden", m !== mode);
    });
    const gradRow = document.getElementById("gradcamToggleRow");
    if (gradRow) gradRow.classList.add("hidden");
    setStageState("STANDBY (" + mode.toUpperCase() + ")", false, "Ready");
    setStatus("Ready for " + mode + " inspection.");
  };

  // Wire up drag-and-drop file zones cleanly
  function bindDropzone(zoneId, inputId, labelId) {
    const zone = document.getElementById(zoneId);
    const input = document.getElementById(inputId);
    const label = document.getElementById(labelId);
    if (!zone || !input || !label) return;

    zone.addEventListener("click", function () {
      input.click();
    });
    input.addEventListener("change", function () {
      if (input.files && input.files.length > 0) {
        const f = input.files[0];
        const mb = (f.size / (1024 * 1024)).toFixed(2);
        label.textContent = "Selected: " + f.name + " (" + mb + " MB)";
      }
    });
    zone.addEventListener("dragover", function (e) {
      e.preventDefault();
      zone.classList.add("dragover");
    });
    zone.addEventListener("dragleave", function () {
      zone.classList.remove("dragover");
    });
    zone.addEventListener("drop", function (e) {
      e.preventDefault();
      zone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        input.files = e.dataTransfer.files;
        const f = input.files[0];
        const mb = (f.size / (1024 * 1024)).toFixed(2);
        label.textContent = "Selected: " + f.name + " (" + mb + " MB)";
      }
    });
  }

  bindDropzone("videoDropzone", "videoFileInput", "videoFileLabel");
  bindDropzone("photoDropzone", "photoFileInput", "photoFileLabel");

  // -------------------------------------------------------------------------
  // Mode 1: Live Camera Stream (Webcam & Mobile Back Camera)
  // -------------------------------------------------------------------------
  const startLiveBtn = document.getElementById("btnStartLive");
  const stopLiveBtn = document.getElementById("btnStopLive");
  const cameraFacingSelect = document.getElementById("cameraFacingSelect");

  function stopCameraHardware() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (t) {
        t.stop();
      });
      mediaStream = null;
    }
  }

  async function startLiveCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert(
        "Browser blocked camera access on insecure HTTP. Start server with: py -3.11 -m app.main --https and open the https:// URL on your mobile phone."
      );
      return;
    }

    resetCounters();
    const facing = cameraFacingSelect ? cameraFacingSelect.value : "environment";

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 800 }, height: { ideal: 600 } },
        audio: false,
      });
      hiddenVideo.srcObject = mediaStream;
      await hiddenVideo.play();
    } catch (err) {
      alert("Camera permission error: " + err.message);
      return;
    }

    const fd = new FormData();
    fd.append("environment", envSelect.value);
    fd.append("spoiled_threshold", threshInput.value);

    const res = await fetch("/api/live/start", { method: "POST", body: fd });
    if (!res.ok) {
      alert("Could not start live tracking session.");
      stopCameraHardware();
      return;
    }

    const data = await res.json();
    liveSessionId = data.live_id;
    liveLoopRunning = true;
    lastFrameTimestamp = performance.now();
    startLiveBtn.disabled = true;
    stopLiveBtn.disabled = false;
    setStageState("LIVE TRACKING", true, "Starting...");
    setStatus("Live ByteTrack scanning active. Move camera steadily in one direction.");
    pumpLiveFrame();
  }

  async function pumpLiveFrame() {
    if (!liveLoopRunning || !liveSessionId) return;

    const vw = hiddenVideo.videoWidth || 640;
    const vh = hiddenVideo.videoHeight || 480;
    const targetW = Math.min(720, vw);
    const targetH = Math.round((vh / vw) * targetW);
    hiddenCanvas.width = targetW;
    hiddenCanvas.height = targetH;

    const ctx = hiddenCanvas.getContext("2d");
    ctx.drawImage(hiddenVideo, 0, 0, targetW, targetH);

    hiddenCanvas.toBlob(
      async function (blob) {
        if (!blob || !liveLoopRunning) return;
        const fd = new FormData();
        fd.append("live_id", liveSessionId);
        fd.append("spoiled_threshold", threshInput.value);
        fd.append("frame", blob, "frame.jpg");

        try {
          const resp = await fetch("/api/live/frame", { method: "POST", body: fd });
          if (resp.ok && liveLoopRunning) {
            const payload = await resp.json();
            const now = performance.now();
            const fps = (1000 / Math.max(now - lastFrameTimestamp, 1)).toFixed(1);
            lastFrameTimestamp = now;
            showAnnotatedImage(payload.annotated_jpeg);
            updateCounters(payload.total_count, payload.counts);
            setStageState("LIVE TRACKING", true, fps + " FPS | Frame #" + payload.frames_processed);
          }
        } catch (_err) {
          // Continue on transient Wi-Fi drop
        }

        if (liveLoopRunning) {
          requestAnimationFrame(pumpLiveFrame);
        }
      },
      "image/jpeg",
      0.8
    );
  }

  async function stopLiveCameraAndReport() {
    if (!liveSessionId) return;
    liveLoopRunning = false;
    stopCameraHardware();
    startLiveBtn.disabled = false;
    stopLiveBtn.disabled = true;
    setStageState("BUILDING REPORT", false, "Finalizing");
    setStatus("Finalizing unique counts and building single-page A4 PDF report...");

    const fd = new FormData();
    fd.append("live_id", liveSessionId);
    liveSessionId = null;

    const resp = await fetch("/api/live/stop", { method: "POST", body: fd });
    if (resp.ok) {
      const report = await resp.json();
      showCompletedReport(report);
      setStageState("SCAN COMPLETE", false, "Saved #" + report.session_id);
      setStatus("Live inspection saved. Download your PDF report on the right.");
    } else {
      setStageState("ERROR", false, "Failed");
      setStatus("Could not generate report for live session.");
    }
  }

  if (startLiveBtn) startLiveBtn.addEventListener("click", startLiveCamera);
  if (stopLiveBtn) stopLiveBtn.addEventListener("click", stopLiveCameraAndReport);

  // -------------------------------------------------------------------------
  // Mode 2: Uploaded Video Live Playback & Running Counter
  // -------------------------------------------------------------------------
  const videoFileInput = document.getElementById("videoFileInput");
  const startVideoBtn = document.getElementById("btnStartVideo");
  const stopVideoBtn = document.getElementById("btnStopVideo");
  const videoProgressWrap = document.getElementById("videoProgressWrap");
  const videoProgressBar = document.getElementById("videoProgressFill");
  const videoProgressText = document.getElementById("videoProgressLabel");

  async function startUploadedVideoAnalysis() {
    if (!videoFileInput.files || videoFileInput.files.length === 0) {
      alert("Select or drop a tomato video file first.");
      return;
    }

    resetCounters();
    startVideoBtn.disabled = true;
    stopVideoBtn.disabled = false;
    videoProgressWrap.classList.remove("hidden");
    videoProgressBar.style.width = "0%";
    videoProgressText.textContent = "Uploading clip...";
    setStageState("UPLOADING VIDEO", true, "0%");
    setStatus("Uploading video for live ByteTrack preview...");

    const fd = new FormData();
    fd.append("environment", envSelect.value);
    fd.append("spoiled_threshold", threshInput.value);
    fd.append("video_file", videoFileInput.files[0]);

    const res = await fetch("/api/video/upload", { method: "POST", body: fd });
    if (!res.ok) {
      alert("Video upload failed.");
      startVideoBtn.disabled = false;
      stopVideoBtn.disabled = true;
      setStageState("STANDBY", false, "Idle");
      return;
    }

    const data = await res.json();
    activeVideoJobId = data.job_id;
    setStatus("Streaming live annotated video playback and counting unique fruit...");

    activeEventSource = new EventSource("/api/video/stream/" + activeVideoJobId);
    activeEventSource.onmessage = function (ev) {
      const msg = JSON.parse(ev.data);
      if (msg.type === "frame") {
        showAnnotatedImage(msg.annotated_jpeg);
        updateCounters(msg.total_count, msg.counts);
        videoProgressBar.style.width = msg.progress + "%";
        videoProgressText.textContent = "Live Tracking Playback: " + msg.progress + "%";
        setStageState("PLAYING & COUNTING", true, msg.progress + "%");
      } else if (msg.type === "complete") {
        activeEventSource.close();
        activeEventSource = null;
        activeVideoJobId = null;
        startVideoBtn.disabled = false;
        stopVideoBtn.disabled = true;
        videoProgressBar.style.width = "100%";
        videoProgressText.textContent = "Completed (100%)";
        showCompletedReport(msg.report);
        setStageState("VIDEO COMPLETE", false, "Saved #" + msg.report.session_id);
        setStatus("Video tracking finished. Single-page PDF report ready.");
      }
    };

    activeEventSource.onerror = function () {
      if (activeEventSource) {
        activeEventSource.close();
        activeEventSource = null;
      }
      startVideoBtn.disabled = false;
      stopVideoBtn.disabled = true;
      setStageState("DISCONNECTED", false, "Stopped");
    };
  }

  async function stopUploadedVideoEarly() {
    if (!activeVideoJobId) return;
    stopVideoBtn.disabled = true;
    setStatus("Stopping playback and compiling PDF report...");
    await fetch("/api/video/stop/" + activeVideoJobId, { method: "POST" });
  }

  if (startVideoBtn) startVideoBtn.addEventListener("click", startUploadedVideoAnalysis);
  if (stopVideoBtn) stopVideoBtn.addEventListener("click", stopUploadedVideoEarly);

  // -------------------------------------------------------------------------
  // Mode 3: Photo Upload & Grad-CAM View Switcher
  // -------------------------------------------------------------------------
  const photoFileInput = document.getElementById("photoFileInput");
  const analyzePhotoBtn = document.getElementById("btnAnalyzePhoto");
  const gradcamToggleRow = document.getElementById("gradcamToggleRow");
  const btnShowBoxes = document.getElementById("btnViewBoxes");
  const btnShowGradcam = document.getElementById("btnViewGradcam");

  async function analyzePhoto() {
    if (!photoFileInput.files || photoFileInput.files.length === 0) {
      alert("Select or drop a tomato photo first.");
      return;
    }

    resetCounters();
    analyzePhotoBtn.disabled = true;
    gradcamToggleRow.classList.add("hidden");
    setStageState("ANALYZING PHOTO", true, "Processing");
    setStatus("Detecting and grading tomatoes in uploaded photo...");

    const fd = new FormData();
    fd.append("environment", envSelect.value);
    fd.append("spoiled_threshold", threshInput.value);
    fd.append("photo_file", photoFileInput.files[0]);

    const res = await fetch("/api/photo/analyze", { method: "POST", body: fd });
    analyzePhotoBtn.disabled = false;

    if (!res.ok) {
      alert("Could not analyze photo.");
      setStageState("ERROR", false, "Failed");
      return;
    }

    const payload = await res.json();
    lastPhotoB64 = payload.annotated_jpeg;
    lastGradcamB64 = payload.gradcam_jpeg;

    showAnnotatedImage(lastPhotoB64);
    showCompletedReport(payload.report);
    setStageState("PHOTO GRADED", false, "Saved #" + payload.report.session_id);
    setStatus("Photo inspection saved. Single-page PDF report ready.");

    if (lastGradcamB64) {
      gradcamToggleRow.classList.remove("hidden");
    }
  }

  if (analyzePhotoBtn) analyzePhotoBtn.addEventListener("click", analyzePhoto);
  if (btnShowBoxes) {
    btnShowBoxes.addEventListener("click", function () {
      if (lastPhotoB64) showAnnotatedImage(lastPhotoB64);
    });
  }
  if (btnShowGradcam) {
    btnShowGradcam.addEventListener("click", function () {
      if (lastGradcamB64) showAnnotatedImage(lastGradcamB64);
    });
  }

  window.switchScanMode(currentMode);
})();

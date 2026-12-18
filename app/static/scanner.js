// Client controller for Live Camera, Uploaded Video Live Preview, and Photo Grading (Zero Emojis)

(function () {
  const CLASSES = ["unripe", "ripe", "overripe", "spoiled"];

  // Active state variables
  let currentMode = window.INITIAL_SCAN_MODE || "live";
  let mediaStream = null;
  let liveSessionId = null;
  let liveLoopRunning = false;
  let activeVideoJobId = null;
  let activeEventSource = null;
  let lastPhotoB64 = null;
  let lastGradcamB64 = null;

  // Shared DOM elements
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

  // Update displayed threshold value when slider moves
  if (threshInput && threshLabel) {
    threshInput.addEventListener("input", function () {
      threshLabel.textContent = parseFloat(threshInput.value).toFixed(2);
    });
  }

  function setStatus(message) {
    if (statusMsg) {
      statusMsg.textContent = message;
    }
  }

  function resetCounters() {
    updateCounters(0, { unripe: 0, ripe: 0, overripe: 0, spoiled: 0 });
    if (reportBox) {
      reportBox.classList.add("hidden");
    }
  }

  function updateCounters(total, counts) {
    const totalEl = document.getElementById("countTotal");
    if (totalEl) {
      totalEl.textContent = total;
    }
    CLASSES.forEach(function (cls) {
      const val = counts && counts[cls] ? counts[cls] : 0;
      const pct = total > 0 ? ((val / total) * 100).toFixed(1) : "0.0";
      const numEl = document.getElementById("count_" + cls);
      const barEl = document.getElementById("bar_" + cls);
      if (numEl) {
        numEl.textContent = val + " (" + pct + "%)";
      }
      if (barEl) {
        barEl.style.width = (total > 0 ? (val / total) * 100 : 0) + "%";
      }
    });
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
      " - " +
      report.environment +
      ") saved. Total counted: " +
      report.total_count +
      " tomatoes.";
    downloadPdfBtn.href = report.pdf_download_url;
    reportBox.classList.remove("hidden");
  }

  // Switch between Live Camera, Video Upload, and Photo Upload tabs
  window.switchScanMode = function (mode) {
    if (liveLoopRunning || activeEventSource) {
      alert("Please stop the active scan before switching modes.");
      return;
    }
    currentMode = mode;
    ["live", "video", "photo"].forEach(function (m) {
      const tab = document.getElementById("tabBtn_" + m);
      const panel = document.getElementById("panel_" + m);
      if (tab) tab.classList.toggle("active", m === mode);
      if (panel) panel.classList.toggle("hidden", m !== mode);
    });
    document.getElementById("gradcamToggleRow").classList.add("hidden");
    setStatus("Ready for " + mode + " inspection.");
  };

  // -------------------------------------------------------------------------
  // Mode 1: Live Camera Stream (Webcam and Mobile Phone Back Camera)
  // -------------------------------------------------------------------------
  const startLiveBtn = document.getElementById("btnStartLive");
  const stopLiveBtn = document.getElementById("btnStopLive");
  const cameraFacingSelect = document.getElementById("cameraFacingSelect");

  async function startLiveCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert(
        "Camera access is blocked by the browser. Use http://localhost:8000 on PC, or HTTPS when connecting from a mobile phone over Wi-Fi."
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
      alert("Could not access camera: " + err.message);
      return;
    }

    const formData = new FormData();
    formData.append("environment", envSelect.value);
    formData.append("spoiled_threshold", threshInput.value);

    const res = await fetch("/api/live/start", { method: "POST", body: formData });
    if (!res.ok) {
      alert("Failed to initialize live tracking session.");
      stopCameraHardware();
      return;
    }
    const data = await res.json();
    liveSessionId = data.live_id;
    liveLoopRunning = true;
    startLiveBtn.disabled = true;
    stopLiveBtn.disabled = false;
    setStatus("Live camera tracking active. Move steadily in one direction to avoid recounting.");
    pumpLiveFrame();
  }

  function stopCameraHardware() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (t) {
        t.stop();
      });
      mediaStream = null;
    }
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
            showAnnotatedImage(payload.annotated_jpeg);
            updateCounters(payload.total_count, payload.counts);
          }
        } catch (_err) {
          // Ignore transient frame drop and continue streaming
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
    setStatus("Finalizing tracked counts and building PDF report...");

    const fd = new FormData();
    fd.append("live_id", liveSessionId);
    liveSessionId = null;

    const resp = await fetch("/api/live/stop", { method: "POST", body: fd });
    if (resp.ok) {
      const report = await resp.json();
      showCompletedReport(report);
      setStatus("Live scan complete. PDF report is ready for download.");
    } else {
      setStatus("Could not finalize live session report.");
    }
  }

  if (startLiveBtn) startLiveBtn.addEventListener("click", startLiveCamera);
  if (stopLiveBtn) stopLiveBtn.addEventListener("click", stopLiveCameraAndReport);

  // -------------------------------------------------------------------------
  // Mode 2: Uploaded Video with Live Annotated Playback & Running Counter
  // -------------------------------------------------------------------------
  const videoFileInput = document.getElementById("videoFileInput");
  const startVideoBtn = document.getElementById("btnStartVideo");
  const stopVideoBtn = document.getElementById("btnStopVideo");
  const videoProgressWrap = document.getElementById("videoProgressWrap");
  const videoProgressBar = document.getElementById("videoProgressFill");
  const videoProgressText = document.getElementById("videoProgressLabel");

  async function startUploadedVideoAnalysis() {
    if (!videoFileInput.files || videoFileInput.files.length === 0) {
      alert("Please choose a video file (.mp4, .mov, .avi, .webm) first.");
      return;
    }

    resetCounters();
    startVideoBtn.disabled = true;
    stopVideoBtn.disabled = false;
    videoProgressWrap.classList.remove("hidden");
    videoProgressBar.style.width = "0%";
    videoProgressText.textContent = "Uploading video...";
    setStatus("Uploading video file for live frame-by-frame tracking...");

    const fd = new FormData();
    fd.append("environment", envSelect.value);
    fd.append("spoiled_threshold", threshInput.value);
    fd.append("video_file", videoFileInput.files[0]);

    const res = await fetch("/api/video/upload", { method: "POST", body: fd });
    if (!res.ok) {
      alert("Failed to upload video file.");
      startVideoBtn.disabled = false;
      stopVideoBtn.disabled = true;
      return;
    }

    const data = await res.json();
    activeVideoJobId = data.job_id;
    setStatus("Playing live video preview and tracking unique tomatoes...");

    activeEventSource = new EventSource("/api/video/stream/" + activeVideoJobId);
    activeEventSource.onmessage = function (ev) {
      const msg = JSON.parse(ev.data);
      if (msg.type === "frame") {
        showAnnotatedImage(msg.annotated_jpeg);
        updateCounters(msg.total_count, msg.counts);
        videoProgressBar.style.width = msg.progress + "%";
        videoProgressText.textContent = "Live Analysis Progress: " + msg.progress + "%";
      } else if (msg.type === "complete") {
        activeEventSource.close();
        activeEventSource = null;
        activeVideoJobId = null;
        startVideoBtn.disabled = false;
        stopVideoBtn.disabled = true;
        videoProgressBar.style.width = "100%";
        videoProgressText.textContent = "Completed (100%)";
        showCompletedReport(msg.report);
        setStatus("Video tracking finished. PDF report is ready for download.");
      }
    };

    activeEventSource.onerror = function () {
      if (activeEventSource) {
        activeEventSource.close();
        activeEventSource = null;
      }
      startVideoBtn.disabled = false;
      stopVideoBtn.disabled = true;
      setStatus("Video stream disconnected.");
    };
  }

  async function stopUploadedVideoEarly() {
    if (!activeVideoJobId) return;
    stopVideoBtn.disabled = true;
    setStatus("Stopping video playback and generating PDF report...");
    await fetch("/api/video/stop/" + activeVideoJobId, { method: "POST" });
  }

  if (startVideoBtn) startVideoBtn.addEventListener("click", startUploadedVideoAnalysis);
  if (stopVideoBtn) stopVideoBtn.addEventListener("click", stopUploadedVideoEarly);

  // -------------------------------------------------------------------------
  // Mode 3: Photo Upload & Grad-CAM Explanation Toggle
  // -------------------------------------------------------------------------
  const photoFileInput = document.getElementById("photoFileInput");
  const analyzePhotoBtn = document.getElementById("btnAnalyzePhoto");
  const gradcamToggleRow = document.getElementById("gradcamToggleRow");
  const btnShowBoxes = document.getElementById("btnViewBoxes");
  const btnShowGradcam = document.getElementById("btnViewGradcam");

  async function analyzePhoto() {
    if (!photoFileInput.files || photoFileInput.files.length === 0) {
      alert("Please select a tomato photo first.");
      return;
    }

    resetCounters();
    analyzePhotoBtn.disabled = true;
    gradcamToggleRow.classList.add("hidden");
    setStatus("Analyzing photo and generating PDF report...");

    const fd = new FormData();
    fd.append("environment", envSelect.value);
    fd.append("spoiled_threshold", threshInput.value);
    fd.append("photo_file", photoFileInput.files[0]);

    const res = await fetch("/api/photo/analyze", { method: "POST", body: fd });
    analyzePhotoBtn.disabled = false;

    if (!res.ok) {
      alert("Failed to analyze photo.");
      setStatus("Photo analysis failed.");
      return;
    }

    const payload = await res.json();
    lastPhotoB64 = payload.annotated_jpeg;
    lastGradcamB64 = payload.gradcam_jpeg;

    showAnnotatedImage(lastPhotoB64);
    showCompletedReport(payload.report);
    setStatus("Photo inspection complete. PDF report is ready.");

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

  // Activate requested initial mode on page load
  window.switchScanMode(currentMode);
})();

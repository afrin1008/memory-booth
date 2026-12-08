// ---------- Elements ----------
const video = document.getElementById("video");
const placeholder = document.getElementById("camera-placeholder");
const message = document.getElementById("camera-message");
const startBtn = document.getElementById("start-btn");
const switchBtn = document.getElementById("switch-btn");
const stopBtn = document.getElementById("stop-btn");

const sessionPanel = document.getElementById("session-panel");
const timerSelect = document.getElementById("timer-select");
const countSelect = document.getElementById("count-select");
const captureBtn = document.getElementById("capture-btn");

const countdownEl = document.getElementById("countdown");
const flashEl = document.getElementById("flash");
const badgeEl = document.getElementById("shot-badge");

const results = document.getElementById("results");
const thumbs = document.getElementById("thumbs");
const retakeBtn = document.getElementById("retake-btn");

// ---------- State ----------
let stream = null;
let facingMode = "user";
let isCapturing = false;
let photos = [];

const PHOTO_W = 1024;
const PHOTO_H = 768;

// ---------- Camera ----------
async function startCamera() {
  message.textContent = "";

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    message.textContent = "Your browser doesn't support camera access.";
    return;
  }

  stopStream();

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: facingMode,
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    });

    video.srcObject = stream;
    video.classList.toggle("mirrored", facingMode === "user");
    placeholder.hidden = true;
    startBtn.hidden = true;
    switchBtn.hidden = false;
    stopBtn.hidden = false;
    sessionPanel.hidden = false;
  } catch (err) {
    console.error(err);
    if (err.name === "NotAllowedError") {
      message.textContent = "Camera permission was denied. Please allow camera access in your browser settings and try again.";
    } else if (err.name === "NotFoundError") {
      message.textContent = "No camera was found on this device.";
    } else if (err.name === "NotReadableError") {
      message.textContent = "Your camera is being used by another app. Close it and try again.";
    } else {
      message.textContent = "Couldn't start the camera: " + err.message;
    }
  }
}

function stopStream() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
}

function stopCamera() {
  if (isCapturing) return;
  stopStream();
  video.srcObject = null;
  placeholder.hidden = false;
  startBtn.hidden = false;
  switchBtn.hidden = true;
  stopBtn.hidden = true;
  sessionPanel.hidden = true;
}

function switchCamera() {
  if (isCapturing) return;
  facingMode = facingMode === "user" ? "environment" : "user";
  startCamera();
}

// ---------- Helpers ----------
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function setBusy(busy) {
  isCapturing = busy;
  captureBtn.disabled = busy;
  timerSelect.disabled = busy;
  countSelect.disabled = busy;
  switchBtn.disabled = busy;
  stopBtn.disabled = busy;
}

// ---------- Countdown ----------
async function runCountdown(seconds) {
  countdownEl.hidden = false;
  for (let i = seconds; i >= 1; i--) {
    countdownEl.textContent = i;
    countdownEl.classList.remove("pop");
    void countdownEl.offsetWidth;
    countdownEl.classList.add("pop");
    await sleep(1000);
  }
  countdownEl.hidden = true;
}

function doFlash() {
  flashEl.classList.remove("go");
  void flashEl.offsetWidth;
  flashEl.classList.add("go");
}

// ---------- Capture one photo ----------
function takePhoto() {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_W;
  canvas.height = PHOTO_H;
  const ctx = canvas.getContext("2d");

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const targetRatio = PHOTO_W / PHOTO_H;
  let sx = 0, sy = 0, sw = vw, sh = vh;

  if (vw / vh > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  ctx.save();
  if (facingMode === "user") {
    ctx.translate(PHOTO_W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, PHOTO_W, PHOTO_H);
  ctx.restore();

  if (typeof applyPixelFilter === "function") {
    applyPixelFilter(canvas, currentFilter);
  }

  return canvas.toDataURL("image/jpeg", 0.92);
}

// ---------- Whole session ----------
async function startSession() {
  if (isCapturing || !stream) return;

  const total = parseInt(countSelect.value, 10);
  const seconds = parseInt(timerSelect.value, 10);

  photos = [];
  results.hidden = true;
  thumbs.innerHTML = "";
  message.textContent = "";
  setBusy(true);

  try {
    for (let n = 1; n <= total; n++) {
      badgeEl.hidden = false;
      badgeEl.textContent = "Photo " + n + " of " + total;

      await runCountdown(seconds);
      doFlash();
      photos.push(takePhoto());
      await sleep(700);
    }
    badgeEl.hidden = true;
    setBusy(false);
    await showResults();
  } catch (err) {
    console.error(err);
    badgeEl.hidden = true;
    countdownEl.hidden = true;
    setBusy(false);
    message.textContent = "Something went wrong while taking photos: " + err.message;
  }
}

// ---------- Show results ----------
async function showResults() {
  thumbs.innerHTML = "";
  photos.forEach((src, i) => {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "Photo " + (i + 1);
    thumbs.appendChild(img);
  });

  // strip.js draws the strip
  await setBuilderPhotos(photos);
  results.hidden = false;
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

function retake() {
  photos = [];
  thumbs.innerHTML = "";
  results.hidden = true;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------- Events ----------
startBtn.addEventListener("click", startCamera);
switchBtn.addEventListener("click", switchCamera);
stopBtn.addEventListener("click", stopCamera);
captureBtn.addEventListener("click", startSession);
retakeBtn.addEventListener("click", retake);
window.addEventListener("beforeunload", stopStream);
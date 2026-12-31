import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { KarplusStrongSynth } from "./audio.js";
import {
  advanceStringGesture,
  areBothPalmsOpen,
  distanceBetween,
  frequencyForMidi,
  isOpenPalm,
  noteForLength,
  noteName,
  segmentIntersection,
} from "./instrument.js";
import "./style.css";

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const PINCH_THRESHOLD = 0.055;
const MIN_PLUCK_SPEED = 75;
const PLUCK_COOLDOWN_MS = 110;
const CLEAR_HOLD_MS = 1000;
const CLEAR_FEEDBACK_MS = 1500;
const FINGERTIP_INDICES = [8, 12, 16, 20];
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
  [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
const HAND_COLORS = ["#ffffff", "#b8b8b8"];

const video = document.querySelector("#camera");
const canvas = document.querySelector("#instrument");
const context = canvas.getContext("2d");
const stage = document.querySelector("#stage");
const landingPage = document.querySelector("#landing-page");
const enterInstrument = document.querySelector("#enter-instrument");
const instrumentPage = document.querySelector("#instrument-page");
const cameraToggle = document.querySelector("#camera-toggle");
const cameraButtonLabel = document.querySelector("#camera-button-label");
const soundToggle = document.querySelector("#sound-toggle");
const soundLabel = document.querySelector("#sound-label");
const cameraLabel = document.querySelector("#camera-label");
const emptyState = document.querySelector("#empty-state");
const gestureHint = document.querySelector("#gesture-hint");
const inferenceReadout = document.querySelector("#inference-time");
const errorMessage = document.querySelector("#error-message");

for (const button of document.querySelectorAll(".interactive-hover-button")) {
  button.addEventListener("pointermove", (event) => {
    const bounds = button.getBoundingClientRect();
    button.style.setProperty("--hover-x", `${event.clientX - bounds.left}px`);
    button.style.setProperty("--hover-y", `${event.clientY - bounds.top}px`);
  }, { passive: true });
  button.addEventListener("pointerleave", () => {
    button.style.setProperty("--hover-x", "50%");
    button.style.setProperty("--hover-y", "50%");
  }, { passive: true });
}

let handLandmarker = null;
let audioContext = null;
let synth = null;
let cameraStream = null;
let animationFrame = null;
let running = false;
let muted = false;
let lastVideoTime = -1;
let previousTips = new Map();
let lastPluckTime = new Map();
let latestResult = { landmarks: [] };
let strings = [];
let draftString = null;
let lastInferenceMs = null;
let lastStatsUpdate = 0;
let openPalmStartedAt = null;
let clearGestureFired = false;
let clearFeedbackUntil = 0;

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}

function pinchPoint(landmarks, width, height) {
  const thumb = landmarks[4];
  const index = landmarks[8];
  return {
    x: (thumb.x + index.x) * 0.5 * width,
    y: (thumb.y + index.y) * 0.5 * height,
  };
}

function isPinching(landmarks) {
  const thumb = landmarks[4];
  const index = landmarks[8];
  return Math.hypot(thumb.x - index.x, thumb.y - index.y) <= PINCH_THRESHOLD;
}

function handId(result, index) {
  const category = result.handedness?.[index]?.[0]?.categoryName;
  return category ?? `hand-${index}`;
}

function processGesture(result, width, height) {
  const hands = result.landmarks ?? [];
  const timestamp = performance.now();
  const bothPalmsOpen = areBothPalmsOpen(hands);
  if (bothPalmsOpen) {
    openPalmStartedAt ??= timestamp;
    const holdDuration = timestamp - openPalmStartedAt;
    if (holdDuration >= CLEAR_HOLD_MS && !clearGestureFired) {
      strings = [];
      draftString = null;
      previousTips.clear();
      lastPluckTime.clear();
      clearGestureFired = true;
      clearFeedbackUntil = timestamp + CLEAR_FEEDBACK_MS;
      gestureHint.textContent = "ALL STRINGS CLEARED";
      return;
    }
    if (clearGestureFired) {
      gestureHint.textContent = timestamp < clearFeedbackUntil
        ? "ALL STRINGS CLEARED"
        : "STRINGS CLEARED · KEEP PLAYING";
      return;
    }
  } else {
    openPalmStartedAt = null;
    clearGestureFired = false;
  }

  const pinches = hands
    .map((landmarks, index) => ({
      id: handId(result, index),
      landmarks,
    }))
    .filter((hand) => isPinching(hand.landmarks))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((hand) => pinchPoint(hand.landmarks, width, height));
  const gesture = advanceStringGesture(draftString, pinches);
  draftString = gesture.draft;

  if (draftString !== null) {
    gestureHint.textContent = "RELEASE TO LEAVE YOUR STRING IN THE AIR";
  } else if (gesture.released !== null) {
    strings.push({
      id: crypto.randomUUID(),
      ...gesture.released,
      createdAt: performance.now(),
      flashAt: 0,
      strikePoint: null,
      strength: 0,
    });
    gestureHint.textContent = "SWIPE A FINGERTIP THROUGH A STRING TO PLAY";
  } else if (hands.length === 0) {
    gestureHint.textContent = "SHOW BOTH HANDS TO CREATE A STRING";
  } else {
    gestureHint.textContent = "PINCH WITH BOTH HANDS TO DRAW A STRING";
  }

  if (bothPalmsOpen) {
    const remaining = Math.max(0, CLEAR_HOLD_MS - (timestamp - openPalmStartedAt));
    gestureHint.textContent = `HOLD BOTH PALMS OPEN TO CLEAR · ${(remaining / 1000).toFixed(1)}S`;
  } else if (timestamp < clearFeedbackUntil) {
    gestureHint.textContent = "ALL STRINGS CLEARED";
  }
}

function processPlucks(result, width, height, timestamp) {
  const currentTips = new Map();
  const pluckedThisFrame = new Set();
  const hands = result.landmarks ?? [];

  hands.forEach((landmarks, handIndex) => {
    const id = handId(result, handIndex);
    for (const landmarkIndex of FINGERTIP_INDICES) {
      const landmark = landmarks[landmarkIndex];
      if (!landmark) continue;

      const key = `${id}-${landmarkIndex}`;
      const current = {
        x: (1 - landmark.x) * width,
        y: landmark.y * height,
        time: timestamp,
      };
      const previous = previousTips.get(key);
      currentTips.set(key, current);
      if (!previous) continue;

      const elapsedSeconds = Math.max(0.001, (timestamp - previous.time) / 1000);
      const speed = distanceBetween(previous, current) / elapsedSeconds;
      if (speed < MIN_PLUCK_SPEED) continue;

      for (const string of strings) {
        if (pluckedThisFrame.has(string.id)) continue;
        const crossing = segmentIntersection(
          previous,
          current,
          string.start,
          string.end,
        );
        if (!crossing) continue;
        if (timestamp - (lastPluckTime.get(string.id) ?? 0) < PLUCK_COOLDOWN_MS) {
          continue;
        }

        const strength = Math.min(1, speed / 1200);
        synth?.pluck(frequencyForMidi(string.midiNote), speed);
        string.flashAt = timestamp;
        string.strikePoint = crossing;
        string.strength = strength;
        lastPluckTime.set(string.id, timestamp);
        pluckedThisFrame.add(string.id);
      }
    }
  });

  previousTips = currentTips;
}

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function drawString(string, timestamp, draft = false) {
  const { start, end } = string;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const normal = { x: -dy / length, y: dx / length };
  const age = timestamp - (string.flashAt || 0);
  const flash = !draft && age < 360 ? 1 - age / 360 : 0;
  const points = [];
  const steps = 48;

  for (let index = 0; index <= steps; index += 1) {
    const position = index / steps;
    let displacement = 0;
    if (flash > 0) {
      const strikePosition = string.strikePoint
        ? Math.max(0, Math.min(1, (
          (string.strikePoint.x - start.x) * dx
          + (string.strikePoint.y - start.y) * dy
        ) / (length * length)))
        : 0.5;
      const envelope = Math.sin(Math.PI * position)
        * Math.exp(-Math.abs(position - strikePosition) * 3);
      displacement = Math.sin(position * 42 - age * 0.045)
        * envelope * 9 * string.strength * flash;
    }
    points.push({
      x: start.x + dx * position + normal.x * displacement,
      y: start.y + dy * position + normal.y * displacement,
    });
  }

  const color = draft ? "#ffffff" : "#f2f2f2";
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  points.forEach((point, index) => {
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  context.strokeStyle = draft ? "rgba(255, 255, 255, .32)" : "rgba(255, 255, 255, .2)";
  context.lineWidth = 12 + flash * 8;
  context.shadowColor = color;
  context.shadowBlur = 12 + flash * 30;
  context.stroke();
  context.shadowBlur = 0;
  context.strokeStyle = color;
  context.lineWidth = draft ? 1.5 : 2 + flash * 2;
  context.setLineDash([]);
  context.stroke();
  context.setLineDash([]);

  for (const endpoint of [start, end]) {
    context.beginPath();
    context.arc(endpoint.x, endpoint.y, draft ? 6 : 5, 0, Math.PI * 2);
    context.fillStyle = draft ? "#ffffff" : "#f2f2f2";
    context.shadowColor = color;
    context.shadowBlur = 14;
    context.fill();
    context.shadowBlur = 0;
  }

  const midpoint = {
    x: (start.x + end.x) * 0.5,
    y: (start.y + end.y) * 0.5,
  };
  const lengthLabel = `${Math.round(length)} PX`;
  const noteLabel = draft ? noteName(noteForLength(length)) : noteName(string.midiNote);
  const badgeText = `${noteLabel}  ·  ${lengthLabel}`;
  context.font = "600 10px 'DM Mono', monospace";
  const badgeWidth = context.measureText(badgeText).width + 20;
  roundedRect(context, midpoint.x - badgeWidth / 2, midpoint.y - 27, badgeWidth, 22, 11);
  context.fillStyle = "rgba(14, 22, 20, .84)";
  context.fill();
  context.strokeStyle = "rgba(255, 255, 255, .24)";
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = "#f5f5f5";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(badgeText, midpoint.x, midpoint.y - 16);
  context.restore();
}

function drawHands(result, width, height) {
  const hands = result.landmarks ?? [];
  hands.forEach((landmarks, handIndex) => {
    const color = HAND_COLORS[handIndex % HAND_COLORS.length];
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = `${color}bb`;
    context.lineWidth = 1.5;
    for (const [fromIndex, toIndex] of HAND_CONNECTIONS) {
      const from = landmarks[fromIndex];
      const to = landmarks[toIndex];
      if (!from || !to) continue;
      context.beginPath();
      context.moveTo((1 - from.x) * width, from.y * height);
      context.lineTo((1 - to.x) * width, to.y * height);
      context.stroke();
    }

    for (let index = 0; index < landmarks.length; index += 1) {
      const landmark = landmarks[index];
      const fingertip = [4, ...FINGERTIP_INDICES].includes(index);
      const x = (1 - landmark.x) * width;
      const y = landmark.y * height;
      context.beginPath();
      context.arc(x, y, fingertip ? 3.5 : 1.8, 0, Math.PI * 2);
      context.fillStyle = fingertip ? color : "rgba(255, 255, 255, .76)";
      context.shadowColor = fingertip ? color : "transparent";
      context.shadowBlur = fingertip ? 9 : 0;
      context.fill();
    }
    context.restore();
  });
}

function drawFrame(result, timestamp) {
  const bounds = canvas.getBoundingClientRect();
  const width = bounds.width;
  const height = bounds.height;
  const pixelRatio = window.devicePixelRatio || 1;
  if (
    canvas.width !== Math.round(width * pixelRatio)
    || canvas.height !== Math.round(height * pixelRatio)
  ) {
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
  }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);

  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    const drawnWidth = video.videoWidth * scale;
    const drawnHeight = video.videoHeight * scale;
    context.save();
    context.translate(width, 0);
    context.scale(-1, 1);
    context.drawImage(
      video,
      (width - drawnWidth) * 0.5,
      (height - drawnHeight) * 0.5,
      drawnWidth,
      drawnHeight,
    );
    context.restore();
  } else {
    context.fillStyle = "#080808";
    context.fillRect(0, 0, width, height);
  }

  context.fillStyle = "rgba(9, 14, 13, .22)";
  context.fillRect(0, 0, width, height);
  for (const string of strings) drawString(string, timestamp);
  if (draftString) drawString(draftString, timestamp, true);
  drawHands(result, width, height);
}

function updateStats(timestamp) {
  if (timestamp - lastStatsUpdate < 250) return;
  inferenceReadout.textContent = lastInferenceMs === null
    ? "—"
    : lastInferenceMs.toFixed(1);
  lastStatsUpdate = timestamp;
}

function frameLoop() {
  if (!running) return;
  const timestamp = performance.now();
  let result = { landmarks: [] };
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    if (video.currentTime !== lastVideoTime) {
      const started = performance.now();
      result = handLandmarker.detectForVideo(video, timestamp);
      lastInferenceMs = performance.now() - started;
      lastVideoTime = video.currentTime;
      latestResult = result;
      processGesture(result, canvas.clientWidth, canvas.clientHeight);
      processPlucks(result, canvas.clientWidth, canvas.clientHeight, timestamp);
    } else {
      result = latestResult;
    }
  }
  drawFrame(result, timestamp);
  updateStats(timestamp);
  animationFrame = requestAnimationFrame(frameLoop);
}

async function createHandLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  const options = {
    baseOptions: { modelAssetPath: MODEL_URL },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };
  try {
    return await HandLandmarker.createFromOptions(vision, {
      ...options,
      baseOptions: { ...options.baseOptions, delegate: "GPU" },
    });
  } catch (gpuError) {
    try {
      return await HandLandmarker.createFromOptions(vision, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: "CPU" },
      });
    } catch (cpuError) {
      const gpuMessage = gpuError instanceof Error ? gpuError.message : String(gpuError);
      const cpuMessage = cpuError instanceof Error ? cpuError.message : String(cpuError);
      throw new Error(
        `MediaPipe GPU setup failed (${gpuMessage}); CPU fallback failed (${cpuMessage})`,
        { cause: cpuError },
      );
    }
  }
}

async function startCamera() {
  clearError();
  cameraToggle.disabled = true;
  cameraButtonLabel.textContent = "Starting…";
  try {
    audioContext ??= new AudioContext({ latencyHint: "interactive" });
    await audioContext.resume();
    synth ??= new KarplusStrongSynth(audioContext);
    handLandmarker ??= await createHandLandmarker();
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, max: 60 },
      },
    });
    video.srcObject = cameraStream;
    await video.play();
    running = true;
    lastVideoTime = -1;
    latestResult = { landmarks: [] };
    previousTips.clear();
    stage.classList.add("is-live");
    cameraLabel.textContent = "CAMERA LIVE";
    cameraToggle.classList.add("is-live");
    cameraButtonLabel.textContent = "Stop camera";
    emptyState.hidden = true;
    animationFrame = requestAnimationFrame(frameLoop);
  } catch (error) {
    stopCamera();
    const reason = error instanceof Error ? error.message : String(error);
    showError(`Could not start AirStrings: ${reason}`);
    cameraButtonLabel.textContent = "Try again";
  } finally {
    cameraToggle.disabled = false;
  }
}

function stopCamera() {
  running = false;
  if (animationFrame !== null) cancelAnimationFrame(animationFrame);
  animationFrame = null;
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  video.srcObject = null;
  if (handLandmarker) {
    handLandmarker.close();
    handLandmarker = null;
  }
  draftString = null;
  previousTips.clear();
  openPalmStartedAt = null;
  clearGestureFired = false;
  latestResult = { landmarks: [] };
  cameraLabel.textContent = "CAMERA OFF";
  cameraToggle.classList.remove("is-live");
  cameraButtonLabel.textContent = "Start camera";
  emptyState.hidden = false;
  stage.classList.remove("is-live");
  gestureHint.textContent = "PINCH WITH BOTH HANDS TO DRAW A STRING";
  inferenceReadout.textContent = "—";
  drawFrame(latestResult, performance.now());
}

cameraToggle.addEventListener("click", () => {
  if (running) stopCamera();
  else void startCamera();
});

enterInstrument.addEventListener("click", () => {
  landingPage.hidden = true;
  instrumentPage.hidden = false;
  drawFrame(latestResult, performance.now());
});

soundToggle.addEventListener("click", async () => {
  if (!audioContext) {
    audioContext = new AudioContext({ latencyHint: "interactive" });
    synth = new KarplusStrongSynth(audioContext);
  }
  await audioContext.resume();
  muted = !muted;
  synth.setMuted(muted);
  soundToggle.setAttribute("aria-pressed", String(muted));
  soundToggle.classList.toggle("is-muted", muted);
  soundLabel.textContent = muted ? "Sound off" : "Sound on";
});

new ResizeObserver(() => drawFrame(latestResult, performance.now()))
  .observe(stage);
drawFrame({ landmarks: [] }, performance.now());

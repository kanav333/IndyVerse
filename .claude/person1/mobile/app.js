// Backend port must match person1/backend/server.js (default 3002).
// API base: same-origin when page is served from Node on :3002 or from ngrok (HTTPS).
// Otherwise: http://<hostname>:3002 (e.g. python :3333 + API on :3002).
const BACKEND_PORT = 3002;

/** ngrok / localtunnel / cloudflare tunnel — API is same origin as the page (HTTPS, no :3002). */
function isTunnelHostname(host) {
  if (!host) return false;
  const h = host.toLowerCase();
  return (
    h.includes("ngrok") ||
    h.endsWith(".loca.lt") ||
    h.includes("trycloudflare") ||
    h.includes("localhost.run") ||
    h.includes("serveo.net") ||
    h.includes("pagekite.me")
  );
}

function resolveBackendUrl() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("api");
  if (fromQuery) return fromQuery.replace(/\/$/, "");

  const { protocol, hostname, port, origin } = window.location;
  const host = hostname || "";

  if (protocol === "https:" && host && (!port || port === "443")) {
    return origin.replace(/\/$/, "");
  }

  if (protocol === "http:" && host && isTunnelHostname(host)) {
    return origin.replace(/\/$/, "");
  }

  if (port === String(BACKEND_PORT)) {
    return origin.replace(/\/$/, "");
  }

  if (host) {
    return `http://${host}:${BACKEND_PORT}`;
  }
  return `http://127.0.0.1:${BACKEND_PORT}`;
}

function fetchExtraHeaders(extra) {
  const h = { ...extra };
  const host = typeof window !== "undefined" ? window.location.hostname || "" : "";
  if (host.toLowerCase().includes("ngrok")) {
    h["ngrok-skip-browser-warning"] = "true";
  }
  return h;
}

const BACKEND_URL = resolveBackendUrl();
const FRAME_INTERVAL_MS = 500;
const CAMERA_ID = "iphone_cam_1";
const CLIP_RATE_LIMIT_MS = 10_000;

/** WebSocket URL for danger notifications (same host as API). */
function backendWsConnectUrl() {
  const base = BACKEND_URL.replace(/\/$/, "");
  const u = new URL(base);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = "/ws";
  u.searchParams.set("camera_id", CAMERA_ID);
  return u.toString();
}

/**
 * Rolling ~10s buffer of 1s MediaRecorder chunks; smooth clip on danger events.
 * Non-fatal if unsupported (JPEG + server FFmpeg fallback still work).
 */
class SmoothVideoRecorder {
  constructor(mediaStream) {
    /** @type {MediaStream} */
    this.mediaStream = mediaStream;
    /** @type {{ t: number, blob: Blob }[]} */
    this.chunks = [];
    this.maxChunks = 10;
    /** @type {MediaRecorder | null} */
    this.recorder = null;
    /** @type {string} */
    this.mimeType = "";
  }

  static pickMimeType() {
    if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
      return "";
    }
    const candidates = [
      'video/mp4;codecs="avc1.42E01E"',
      "video/mp4",
      "video/webm;codecs=h264",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  }

  start() {
    this.mimeType = SmoothVideoRecorder.pickMimeType();
    if (!this.mimeType) return false;
    try {
      this.recorder = new MediaRecorder(this.mediaStream, {
        mimeType: this.mimeType,
        videoBitsPerSecond: 2_500_000,
      });
    } catch (e) {
      console.warn("SmoothVideoRecorder: MediaRecorder ctor failed", e);
      return false;
    }
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push({ t: Date.now(), blob: e.data });
        while (this.chunks.length > this.maxChunks) this.chunks.shift();
      }
    };
    try {
      this.recorder.start(1000);
    } catch (e) {
      console.warn("SmoothVideoRecorder: start failed", e);
      this.recorder = null;
      return false;
    }
    console.log("Smooth video recorder started:", this.mimeType);
    return true;
  }

  stop() {
    if (this.recorder && this.recorder.state !== "inactive") {
      try {
        this.recorder.stop();
      } catch (_) {
        /* ignore */
      }
    }
    this.recorder = null;
    this.chunks = [];
    this.mimeType = "";
  }

  /**
   * @param {number} durationSec target length (~5s via five 1s chunks)
   * @returns {Promise<Blob | null>}
   */
  async getRecentClip(durationSec) {
    const n = Math.min(10, Math.max(1, Math.ceil(Number(durationSec) || 5)));
    if (this.chunks.length === 0) return null;
    const slice = this.chunks.slice(-n);
    const parts = slice.map((c) => c.blob);
    const baseType = (this.mimeType || "video/webm").split(";")[0].trim();
    return new Blob(parts, { type: baseType || "video/webm" });
  }
}

const preview = document.getElementById("preview");
const canvas = document.getElementById("capture");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const apiHintEl = document.getElementById("apiHint");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");

if (apiHintEl) {
  apiHintEl.style.whiteSpace = "pre-line";
  const tunnel =
    /ngrok|trycloudflare|loca\.lt/i.test(window.location.hostname || "") ||
    window.location.protocol === "https:";
  apiHintEl.textContent = [
    `API: ${BACKEND_URL}`,
    tunnel
      ? "JPEG mode (works through ngrok). WebRTC needs LAN — open http://192.168.x.x:3002 or use ?mode=webrtc on LAN only."
      : "LAN: WebRTC mode when opened over http://<Mac-IP>:3002/.",
    "Tap Start — iOS must show the camera prompt (use Safari).",
  ].join("\n");
}

/** @type {MediaStream | null} */
let stream = null;
/** @type {ReturnType<typeof setInterval> | null} */
let sendTimer = null;
/** @type {boolean} */
let posting = false;
/** @type {boolean} */
let startInFlight = false;
/** @type {SmoothVideoRecorder | null} */
let smoothRecorder = null;
/** @type {WebSocket | null} */
let dangerWs = null;
/** @type {number} */
let lastClipSentAt = 0;

function setStatus(state, message) {
  statusEl.dataset.state = state;
  statusEl.textContent = message;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result;
      const comma = dataUrl.indexOf(",");
      resolve(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const HEALTH_TIMEOUT_MS = 8000;

function pingBackend() {
  const base = BACKEND_URL.replace(/\/$/, "");
  const url = `${base}/health?t=${Date.now()}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), HEALTH_TIMEOUT_MS);
  return fetch(url, {
    method: "GET",
    cache: "no-store",
    signal: ctrl.signal,
    headers: fetchExtraHeaders({}),
    mode: "cors",
  })
    .then((res) => {
      if (!res.ok) throw new Error(`health ${res.status}`);
    })
    .finally(() => {
      clearTimeout(timer);
    });
}

function waitPreviewReady() {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      preview.play().then(resolve).catch(reject);
    };
    if (preview.readyState >= 1) {
      finish();
    } else {
      preview.onloadedmetadata = () => finish();
      setTimeout(() => {
        if (settled) return;
        if (preview.readyState >= 1) finish();
        else reject(new Error("camera preview timeout"));
      }, 12000);
    }
  });
}

function explainCamError(err) {
  const name = err && typeof err === "object" && "name" in err ? String(err.name) : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera blocked — Settings → Safari → Camera, or Privacy → Camera → Safari.";
  }
  if (name === "NotFoundError") return "No camera on this device.";
  if (name === "NotReadableError") return "Camera in use — close other apps.";
  if (name === "SecurityError" || name === "NotSupportedError") {
    return "Use Safari over https:// (ngrok) — getUserMedia may block plain http:// on LAN.";
  }
  return err instanceof Error ? err.message : "Camera failed";
}

function releaseCamera() {
  if (stream) {
    try {
      stream.getTracks().forEach((t) => t.stop());
    } catch (_) {
      /* ignore */
    }
    stream = null;
  }
  preview.srcObject = null;
}

function grabJpegBlob() {
  const w = preview.videoWidth;
  const h = preview.videoHeight;
  if (!w || !h) return Promise.resolve(null);

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  ctx.drawImage(preview, 0, 0, w, h);
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob),
      "image/jpeg",
      0.72
    );
  });
}

function stopIntervalOnly() {
  if (sendTimer) {
    clearInterval(sendTimer);
    sendTimer = null;
  }
  btnStart.disabled = false;
  btnStop.disabled = true;
}

function disconnectDangerWebSocket() {
  if (dangerWs) {
    try {
      dangerWs.close();
    } catch (_) {
      /* ignore */
    }
    dangerWs = null;
  }
}

function connectDangerWebSocket() {
  disconnectDangerWebSocket();
  try {
    dangerWs = new WebSocket(backendWsConnectUrl());
    dangerWs.onmessage = (ev) => {
      let data;
      try {
        data = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (data.type !== "danger_detected") return;
      if (Date.now() - lastClipSentAt < CLIP_RATE_LIMIT_MS) return;
      if (!smoothRecorder) return;
      void (async () => {
        try {
          const blob = await smoothRecorder.getRecentClip(5);
          if (!blob || blob.size < 64) return;
          lastClipSentAt = Date.now();
          await sendVideoClip(blob, smoothRecorder.mimeType || "video/webm");
        } catch (e) {
          console.warn("danger clip upload failed", e);
        }
      })();
    };
    dangerWs.onerror = () => {
      console.warn("Danger WebSocket error (non-fatal)");
    };
  } catch (e) {
    console.warn("Danger WebSocket connect failed (non-fatal)", e);
  }
}

async function sendVideoClip(blob, codecHint) {
  const ts = new Date().toISOString();
  const url = `${BACKEND_URL.replace(/\/$/, "")}/api/clip`;
  const video_base64 = await blobToBase64(blob);
  const res = await fetch(url, {
    method: "POST",
    headers: fetchExtraHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      camera_id: CAMERA_ID,
      timestamp: ts,
      codec: codecHint || "",
      video_base64,
    }),
  });
  if (res.status === 413) {
    console.warn("Clip rejected: too large");
    return;
  }
  if (res.status === 429) {
    console.warn("Clip rate-limited");
    return;
  }
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`clip HTTP ${res.status} ${t.slice(0, 120)}`);
  }
  console.log("Video clip sent successfully");
}

async function postFrame() {
  if (posting) return;
  const blob = await grabJpegBlob();
  if (!blob) return;

  posting = true;
  const ts = new Date().toISOString();
  const url = `${BACKEND_URL.replace(/\/$/, "")}/api/frame`;

  try {
    const image_jpeg_base64 = await blobToBase64(blob);
    const res = await fetch(url, {
      method: "POST",
      headers: fetchExtraHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        camera_id: CAMERA_ID,
        timestamp: ts,
        image_jpeg_base64,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setStatus("sending", "Sending");
  } catch (err) {
    console.error(err);
    setStatus("failed", "Failed");
    stopIntervalOnly();
  } finally {
    posting = false;
  }
}

function startSending() {
  if (sendTimer) return;

  setStatus("sending", "Sending");
  sendTimer = setInterval(() => {
    void postFrame();
  }, FRAME_INTERVAL_MS);

  void postFrame();

  btnStart.disabled = true;
  btnStop.disabled = false;
}

function stopSending() {
  stopIntervalOnly();
  setStatus("connected", "Connected");
}

/**
 * iOS Safari: getUserMedia must be triggered synchronously in the click handler — no `async`
 * handler and no `await` before getUserMedia, or the permission prompt never appears.
 */
function startFromUserGesture() {
  if (btnStart.disabled || startInFlight) return;
  startInFlight = true;

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    setStatus("failed", "Camera unavailable — open this page in Safari (not in-app browser).");
    startInFlight = false;
    return;
  }

  btnStart.disabled = true;
  btnStop.disabled = true;
  setStatus("sending", "Allow camera…");

  const constraints = {
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  };

  navigator.mediaDevices
    .getUserMedia(constraints)
    .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }))
    .then((s) => {
      stream = s;
      preview.srcObject = stream;
      preview.muted = true;
      preview.setAttribute("playsinline", "");
      preview.setAttribute("webkit-playsinline", "");
      return waitPreviewReady();
    })
    .then(() => {
      const w = preview.videoWidth;
      const h = preview.videoHeight;
      if (w && h) {
        canvas.width = w;
        canvas.height = h;
      }
      setStatus("sending", "Checking API…");
      return pingBackend();
    })
    .then(() => {
      smoothRecorder = new SmoothVideoRecorder(stream);
      if (!smoothRecorder.start()) {
        smoothRecorder = null;
      }
      connectDangerWebSocket();
      setStatus("connected", "Connected");
      startSending();
    })
    .catch((e) => {
      console.error(e);
      releaseCamera();
      setStatus("failed", explainCamError(e));
      btnStart.disabled = false;
      btnStop.disabled = true;
    })
    .finally(() => {
      startInFlight = false;
    });
}

btnStart.addEventListener("click", startFromUserGesture);
// Some iOS contexts swallow click but still fire touchend.
btnStart.addEventListener("touchend", (ev) => {
  ev.preventDefault();
  startFromUserGesture();
}, { passive: false });

btnStop.addEventListener("click", () => {
  if (smoothRecorder) {
    smoothRecorder.stop();
    smoothRecorder = null;
  }
  disconnectDangerWebSocket();
  stopSending();
});

// Startup diagnostics: confirms whether ngrok/LAN API is reachable before tapping Start.
void pingBackend()
  .then(() => {
    if (statusEl.dataset.state === "ready") {
      setStatus("connected", "API reachable — tap Start Sending");
    }
  })
  .catch(() => {
    if (statusEl.dataset.state === "ready") {
      setStatus("failed", `API unreachable at ${BACKEND_URL} — check ngrok/backend`);
    }
  });

/**
 * WebRTC publish to Person1 mediasoup (replaces JPEG interval when using main.mjs).
 * Build: cd ../backend && npm run build:mobile — produces main.bundle.mjs for iPhone (same-origin, no CDN).
 */
import { Device } from "mediasoup-client";

const BACKEND_PORT = 3002;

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

/**
 * API is always same host as this page (Person1 serves `mobile/` + `/api` + `/health`).
 * - ngrok / HTTPS public URL: use `origin` only — never append `:3002` (tunnel terminates on 443).
 * - LAN `http://192.168.x.x`: no TLS → use `:3002` unless page is already on that port.
 */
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
  const host = window.location.hostname || "";
  if (host.toLowerCase().includes("ngrok")) {
    h["ngrok-skip-browser-warning"] = "true";
  }
  return h;
}

const BACKEND_URL = resolveBackendUrl();
const CAMERA_ID = "iphone_cam_1";
const CLIP_RATE_LIMIT_MS = 10_000;

function backendWsConnectUrl() {
  const base = BACKEND_URL.replace(/\/$/, "");
  const u = new URL(base);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = "/ws";
  u.searchParams.set("camera_id", CAMERA_ID);
  return u.toString();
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

class SmoothVideoRecorder {
  constructor(mediaStream) {
    this.mediaStream = mediaStream;
    this.chunks = [];
    this.maxChunks = 10;
    this.recorder = null;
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
const statusEl = document.getElementById("status");
const apiHintEl = document.getElementById("apiHint");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");

if (!statusEl || !preview || !btnStart || !btnStop) {
  throw new Error("Mobile page DOM missing required elements");
}

if (apiHintEl) {
  apiHintEl.style.whiteSpace = "pre-line";
  apiHintEl.textContent = [
    `API: ${BACKEND_URL}`,
    "Tap Start → allow Camera when iOS prompts (Safari).",
    "If the camera prompt never appears: use an https:// URL (ngrok http 3002) — iOS often blocks camera on plain http:// to a LAN IP.",
    "Same Wi‑Fi as Mac :3002. Settings → Safari → Camera → Allow if you denied before.",
  ].join("\n");
}

function setStatus(state, message) {
  statusEl.dataset.state = state;
  statusEl.textContent = message;
}

/**
 * iOS Safari only shows the camera prompt if getUserMedia runs while the tap's user activation
 * is still valid. Awaiting fetch() first consumes that gesture — request camera BEFORE any network call.
 */
function explainGetUserMediaError(err) {
  const name = err && typeof err === "object" && "name" in err ? String(err.name) : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera blocked — Settings → Safari → Camera → Allow, or Settings → Privacy → Camera → Safari.";
  }
  if (name === "NotFoundError") {
    return "No camera found on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Camera is in use by another app — close it and try again.";
  }
  if (name === "SecurityError" || name === "NotSupportedError") {
    return "Safari needs HTTPS for camera over Wi‑Fi (or use Safari on https:// ngrok URL). Try: ngrok http 3002";
  }
  if (err instanceof Error && err.message) return err.message;
  return "Could not open camera.";
}

/** Keep short on iPhone so "Checking API…" does not feel stuck */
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
      return res.json();
    })
    .then((j) => {
      if (!j.webrtc) console.warn("Server reports WebRTC unavailable — check Person1 logs");
    })
    .finally(() => {
      clearTimeout(timer);
    });
}

/** @type {MediaStream | null} */
let stream = null;
/** @type {import('mediasoup-client').types.Producer | null} */
let videoProducer = null;
/** @type {import('mediasoup-client').types.Transport | null} */
let sendTransport = null;
/** @type {SmoothVideoRecorder | null} */
let smoothRecorder = null;
/** @type {WebSocket | null} */
let dangerWs = null;
let lastClipSentAt = 0;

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

async function startWebRtc() {
  const base = BACKEND_URL.replace(/\/$/, "");
  const routerRtpCapabilities = await fetch(`${base}/api/webrtc/rtpCapabilities`, {
    headers: fetchExtraHeaders({}),
  }).then((r) => {
    if (!r.ok) throw new Error(`rtpCapabilities ${r.status}`);
    return r.json();
  });

  const device = new Device();
  await device.load({ routerRtpCapabilities });

  const created = await fetch(`${base}/api/webrtc/createTransport`, {
    method: "POST",
    headers: fetchExtraHeaders({ "Content-Type": "application/json" }),
    body: "{}",
  }).then((r) => {
    if (!r.ok) throw new Error(`createTransport ${r.status}`);
    return r.json();
  });

  sendTransport = device.createSendTransport({
    id: created.id,
    iceParameters: created.iceParameters,
    iceCandidates: created.iceCandidates,
    dtlsParameters: created.dtlsParameters,
  });

  sendTransport.on(
    "connect",
    ({ dtlsParameters }, callback, errback) => {
      void fetch(`${base}/api/webrtc/connectTransport`, {
        method: "POST",
        headers: fetchExtraHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          transportId: sendTransport.id,
          dtlsParameters,
        }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(`connect ${res.status}`);
          callback();
        })
        .catch(errback);
    }
  );

  sendTransport.on(
    "produce",
    ({ kind, rtpParameters, appData }, callback, errback) => {
      void fetch(`${base}/api/webrtc/produce`, {
        method: "POST",
        headers: fetchExtraHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          transportId: sendTransport.id,
          kind,
          rtpParameters,
          appData,
        }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`produce ${res.status}`);
          const { id } = await res.json();
          callback({ id });
        })
        .catch(errback);
    }
  );

  const vid = stream.getVideoTracks()[0];
  if (!vid) throw new Error("no video track");

  videoProducer = await sendTransport.produce({
    track: vid,
    appData: { cameraId: CAMERA_ID },
  });

  setStatus("sending", "Live (WebRTC)");
}

/**
 * @param {{ skipStatus?: boolean }} [opts] — set skipStatus when caller will set failed state (avoid overwriting error text).
 */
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

function stopWebRtc(opts = {}) {
  if (smoothRecorder) {
    smoothRecorder.stop();
    smoothRecorder = null;
  }
  disconnectDangerWebSocket();
  try {
    if (videoProducer) {
      videoProducer.close();
      videoProducer = null;
    }
  } catch (_) {
    /* ignore */
  }
  try {
    if (sendTransport) {
      sendTransport.close();
      sendTransport = null;
    }
  } catch (_) {
    /* ignore */
  }
  if (stream) {
    for (const t of stream.getTracks()) t.stop();
    stream = null;
  }
  preview.srcObject = null;
  if (!opts.skipStatus) {
    setStatus("connected", "Stopped");
  }
  btnStart.disabled = false;
  btnStop.disabled = true;
}

/**
 * iOS Safari: call getUserMedia synchronously in the tap handler (no async/await before it).
 */
btnStart.addEventListener("click", () => {
  if (btnStart.disabled) return;

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    setStatus("failed", "Camera unavailable — open in Safari (not in-app browser).");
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
      setStatus("sending", "Checking API…");
      return pingBackend();
    })
    .then(() => {
      setStatus("sending", "Starting WebRTC…");
      return startWebRtc();
    })
    .then(() => {
      smoothRecorder = new SmoothVideoRecorder(stream);
      if (!smoothRecorder.start()) {
        smoothRecorder = null;
      }
      connectDangerWebSocket();
      btnStart.disabled = true;
      btnStop.disabled = false;
    })
    .catch((e) => {
      console.error(e);
      let message = e instanceof Error ? e.message : "Failed";
      if (e instanceof Error && e.name === "AbortError") {
        message = `API timeout (${HEALTH_TIMEOUT_MS / 1000}s) — try ${BACKEND_URL}/health in Safari`;
      } else if (e instanceof Error && /^health\s+\d+/i.test(e.message)) {
        message = `API unreachable — open ${BACKEND_URL}/health`;
      } else {
        message = explainGetUserMediaError(e);
      }
      stopWebRtc({ skipStatus: true });
      setStatus("failed", message);
      btnStart.disabled = false;
      btnStop.disabled = true;
    });
});

btnStop.addEventListener("click", () => {
  stopWebRtc();
});

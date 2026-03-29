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
    h.includes("localhost.run")
  );
}

function resolveBackendUrl() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("api");
  if (fromQuery) return fromQuery.replace(/\/$/, "");

  const proto = window.location.protocol;
  const port = window.location.port;
  const host = window.location.hostname || "";

  if ((proto === "http:" || proto === "https:") && host) {
    if (isTunnelHostname(host)) {
      return window.location.origin.replace(/\/$/, "");
    }
    if (port === String(BACKEND_PORT)) {
      return window.location.origin.replace(/\/$/, "");
    }
  }

  if (host && host.length > 0) {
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

const preview = document.getElementById("preview");
const canvas = document.getElementById("capture");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const apiHintEl = document.getElementById("apiHint");
const btnStart = document.getElementById("btnStart");
const btnStop = document.getElementById("btnStop");

if (apiHintEl) {
  apiHintEl.style.whiteSpace = "pre-line";
  apiHintEl.textContent = [
    `API: ${BACKEND_URL}`,
    "LAN: open http://<Mac-IP>:3002/ (same server serves this page + API) or :3333 + API on :3002.",
    "If LAN times out: use ngrok — run ngrok http 3002 on Mac, open the https ngrok URL in Safari on iPhone.",
    "If requests time out: same Wi‑Fi, Firewall off, Local Network → Safari ON.",
  ].join("\n");
}

/** @type {MediaStream | null} */
let stream = null;
/** @type {ReturnType<typeof setInterval> | null} */
let sendTimer = null;
/** @type {boolean} */
let posting = false;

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

const FETCH_TIMEOUT_MS = 25000;

async function pingBackend() {
  const base = BACKEND_URL.replace(/\/$/, "");
  const url = `${base}/health?t=${Date.now()}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: ctrl.signal,
      headers: fetchExtraHeaders({}),
    });
    if (!res.ok) throw new Error(`health ${res.status}`);
  } finally {
    clearTimeout(timer);
  }
}

async function ensureCamera() {
  if (stream && stream.active) return;

  const constraints = {
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia(constraints);
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }

  preview.srcObject = stream;
  preview.muted = true;
  preview.setAttribute("playsinline", "");
  preview.setAttribute("webkit-playsinline", "");
  await new Promise((resolve, reject) => {
    preview.onloadedmetadata = () => {
      preview.play().then(resolve).catch(reject);
    };
  });

  const w = preview.videoWidth;
  const h = preview.videoHeight;
  if (w && h) {
    canvas.width = w;
    canvas.height = h;
  }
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

btnStart.addEventListener("click", async () => {
  try {
    setStatus("sending", "Checking API…");
    await pingBackend();
    setStatus("connected", "Connected");
  } catch (e) {
    console.error(e);
    setStatus(
      "failed",
      "API unreachable (timeout) — see hint below · try opening " + BACKEND_URL + "/health in Safari"
    );
    return;
  }

  try {
    await ensureCamera();
    setStatus("connected", "Connected");
  } catch (e) {
    console.error(e);
    setStatus("failed", "Failed");
    return;
  }

  startSending();
});

btnStop.addEventListener("click", () => {
  stopSending();
});


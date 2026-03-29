/**
 * Person1 backend — health check + frame ingestion to disk.
 * - POST /api/frame — JSON { camera_id, timestamp, image_jpeg_base64 }
 * - POST /api/frame — multipart/form-data (fields: camera_id, timestamp; file field: frame)
 * Saves JPEGs under uploads/; inference later (no ML here).
 */

const http = require("node:http");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");
const fsp = require("node:fs/promises");
const busboy = require("busboy");
const { spawn } = require("node:child_process");

// Load GEMINI_API_KEY from person1/ml/.env if not already in environment
(function loadDotEnv() {
  const envPath = path.join(__dirname, "..", "ml", ".env");
  try {
    const lines = fs.readFileSync(envPath, "utf8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (key && val && !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch (_) { /* .env optional */ }
})();

const PORT = Number(process.env.PORT) || 3002;
const MAX_BODY_BYTES = 12 * 1024 * 1024;

const UPLOADS_DIR = path.join(__dirname, "uploads");
const MOBILE_DIR = path.join(__dirname, "..", "mobile");
const OUTPUTS_DIR = path.join(__dirname, "..", "outputs", "predictions");

let frameSeq = 0;

// ─── Terminal colour helpers ──────────────────────────────────────────────────
const C = {
  reset:   "\x1b[0m",
  bold:    "\x1b[1m",
  dim:     "\x1b[2m",
  red:     "\x1b[31m",
  green:   "\x1b[32m",
  yellow:  "\x1b[33m",
  cyan:    "\x1b[36m",
  white:   "\x1b[37m",
  bgRed:   "\x1b[41m",
  bgGreen: "\x1b[42m",
  bgYellow:"\x1b[43m",
};
const cl = (color, text) => `${color}${text}${C.reset}`;
const LINE = "─".repeat(66);
const DLINE = "═".repeat(66);

const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

async function serveMobileStatic(res, urlObj) {
  let pathname = urlObj.pathname || "/";
  if (pathname === "/") pathname = "/index.html";
  const resolved = path.resolve(MOBILE_DIR, "." + pathname);
  if (!resolved.startsWith(MOBILE_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }
  try {
    const st = await fsp.stat(resolved);
    if (!st.isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const buf = await fsp.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const mime = STATIC_MIME[ext] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": mime,
      "Cache-Control": "no-store",
    });
    res.end(buf);
  } catch {
    res.writeHead(404);
    res.end();
  }
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, ngrok-skip-browser-warning",
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sanitizeFilenamePart(s) {
  return String(s).replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);
}

function nextFrameFilename(cameraId, timestamp) {
  frameSeq += 1;
  const safeCam = sanitizeFilenamePart(cameraId);
  const safeTs = sanitizeFilenamePart(timestamp);
  return `${safeCam}_${safeTs}_${frameSeq}_${Date.now()}.jpg`;
}

function logFrameHeader({ cameraId, timestamp, imageBytes, frameNum }) {
  const serverTime = new Date().toISOString();
  const kb = (imageBytes / 1024).toFixed(1);
  console.log(`\n${cl(C.cyan + C.bold, "┌" + "─".repeat(64) + "┐")}`);
  console.log(
    cl(C.cyan + C.bold, "│") +
    cl(C.bold, `  📸 FRAME #${String(frameNum).padEnd(5)}`) +
    cl(C.cyan, `cam: ${cameraId}`) +
    `  ${cl(C.dim, serverTime)}` +
    cl(C.cyan + C.bold, " │")
  );
  console.log(
    cl(C.cyan + C.bold, "│") +
    cl(C.dim, `     ts: ${timestamp}   size: ${kb} KB`) +
    cl(C.cyan + C.bold, " │")
  );
  console.log(`${cl(C.cyan + C.bold, "└" + "─".repeat(64) + "┘")}`);
}

/**
 * Parse JSON from Python inference stdout. Tolerates stray log lines before/after the object.
 */
function parseInferenceJsonStdout(stdout) {
  const s = String(stdout).trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("no JSON object found in stdout");
  }
  return JSON.parse(s.slice(start, end + 1));
}

/** Event types treated as non-emergency for the terminal SAFE/DANGER readout */
const SAFE_EVENT_TYPES = new Set([
  "normal_activity",
  "non_emergency_downward_motion",
  "person_sitting",
  "person_standing",
  "person_walking",
  "person_exercising",
  "person_bending",
  "calm_conversation",
  "person_sleeping_bed",
]);

function isSafeEventType(eventType) {
  return SAFE_EVENT_TYPES.has(String(eventType || ""));
}

/**
 * Run inference pipeline on saved frame.
 * Primary: Gemini Vision (when GEMINI_API_KEY set).
 * Fallback: YOLOv8 + MediaPipe + optical-flow rule engine.
 */
function runMockInference(framePath, cameraId, timestamp) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, "..", "ml", "scripts", "cv_infer.py");

    // Forward GEMINI_API_KEY into the Python child process
    const childEnv = {
      ...process.env,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
    };

    const pythonProcess = spawn("python3", [
      scriptPath,
      "--frame_path", framePath,
      "--camera_id", cameraId,
      "--timestamp", timestamp,
    ], { env: childEnv });

    let stdout = "";
    let stderr = "";

    pythonProcess.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    pythonProcess.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    // 30s timeout — Gemini Vision network round-trip + YOLO/MediaPipe load
    const timeout = setTimeout(() => {
      pythonProcess.kill();
      reject(new Error("Inference timeout (30s exceeded)"));
    }, 30000);

    pythonProcess.on("close", (code) => {
      clearTimeout(timeout);

      if (code !== 0) {
        reject(new Error(`Mock inference failed with code ${code}: ${stderr}`));
        return;
      }

      try {
        const detection = parseInferenceJsonStdout(stdout);
        resolve(detection);
      } catch (e) {
        reject(new Error(`Failed to parse inference JSON: ${e.message}`));
      }
    });

    pythonProcess.on("error", (err) => {
      clearTimeout(timeout);
      reject(new Error(`Failed to spawn Python process: ${err.message}`));
    });
  });
}

/**
 * Save detection JSON to outputs/predictions/
 */
async function saveDetection(detection, cameraId, timestamp) {
  const safeTs = sanitizeFilenamePart(timestamp);
  const filename = `${sanitizeFilenamePart(cameraId)}_${safeTs}_detection.json`;
  const filepath = path.join(OUTPUTS_DIR, filename);
  await fsp.writeFile(filepath, JSON.stringify(detection, null, 2));
  return filepath;
}

async function saveFrameBuffer(buf, cameraId, timestamp) {
  const filename = nextFrameFilename(cameraId, timestamp);
  const filepath = path.join(UPLOADS_DIR, filename);
  await fsp.writeFile(filepath, buf);
  logFrameHeader({
    cameraId,
    timestamp,
    imageBytes: buf.length,
    frameNum: frameSeq,
  });

  // Run inference on saved frame
  try {
    const detection = await runMockInference(filepath, cameraId, timestamp);

    const safe     = isSafeEventType(detection.event_type);
    const engine   = detection.model_version || "unknown";
    const isGemini = engine.includes("gemini");
    const ga       = detection.gemini_analysis || {};

    // ── Verdict banner ──────────────────────────────────────────────────
    if (safe) {
      const banner = `  ✅  SAFE  `;
      console.log(cl(C.bgGreen + C.bold, banner) + cl(C.green + C.bold, `  ${detection.event_type}`));
    } else {
      const banner = `  🚨  DANGER  `;
      console.log(cl(C.bgRed + C.bold, banner) + cl(C.red + C.bold, `  ${detection.event_type.toUpperCase()}`));
    }

    // ── Detail rows ──────────────────────────────────────────────────────
    const pad = (label) => cl(C.dim, label.padEnd(14));
    const isFused   = engine.includes("fused");
    const engineLabel = isFused
      ? `Gemini 🧠 + CV 🔧 fused (${engine})`
      : isGemini
        ? `Gemini 🧠 (${engine})`
        : `CV Rules 🔧 (${engine})`;
    console.log(`  ${pad("Engine:")}  ${engineLabel}`);
    console.log(`  ${pad("Confidence:")} ${cl(C.bold, String(Math.round((detection.confidence || 0) * 100)) + "%")}`);

    const motion = detection.cv_analysis?.motion_intensity;
    if (motion !== undefined && motion !== null) {
      const motionStr = Number(motion).toFixed(1);
      const motionColor = motion > 60 ? C.red : motion > 20 ? C.yellow : C.green;
      console.log(`  ${pad("Motion:")}  ${cl(motionColor, motionStr)}`);
    }

    const severity = ga.severity || detection.severity;
    if (severity) {
      const sevColor = severity === "high" ? C.red : severity === "medium" ? C.yellow : C.green;
      console.log(`  ${pad("Severity:")}  ${cl(sevColor + C.bold, severity.toUpperCase())}`);
    }

    const responder = ga.recommended_responder || detection.recommended_responder;
    if (responder && responder !== "None" && responder !== "none") {
      console.log(`  ${pad("Responder:")} ${cl(C.red + C.bold, "▶  " + responder)}`);
    }

    const motionless = detection.motionless_duration;
    if (motionless !== undefined && motionless !== null && motionless > 0) {
      console.log(`  ${pad("Motionless:")} ${cl(C.yellow, motionless + "s")}`);
    }

    const people = detection.cv_analysis?.people_detected;
    if (people !== undefined) {
      console.log(`  ${pad("People:")}  ${people}`);
    }

    if (detection.summary) {
      const summaryLines = detection.summary.match(/.{1,80}/g) || [];
      console.log(`  ${pad("Summary:")}  ${cl(C.dim, summaryLines[0] || "")}`);
      for (let i = 1; i < summaryLines.length && i < 3; i++) {
        console.log(`  ${" ".repeat(16)} ${cl(C.dim, summaryLines[i])}`);
      }
    }

    const reason = ga.reason;
    if (reason) {
      console.log(`  ${pad("Reason:")}  ${cl(C.dim, reason.slice(0, 100))}`);
    }

    // ── Hour 7 — Keyword labels ───────────────────────────────────────────
    const keywordLabels = detection.keyword_labels;
    const keywordScore  = detection.keyword_score;
    if (Array.isArray(keywordLabels) && keywordLabels.length > 0) {
      const dangerKw = keywordLabels.filter((k) => k.delta > 0).map((k) => k.keyword);
      const safeKw   = keywordLabels.filter((k) => k.delta < 0).map((k) => k.keyword);
      const scoreStr = keywordScore >= 0
        ? cl(C.red,   `+${keywordScore.toFixed(2)}`)
        : cl(C.green, `${keywordScore.toFixed(2)}`);
      if (dangerKw.length > 0) {
        console.log(`  ${pad("KW Danger:")} ${cl(C.red,   dangerKw.join(", "))}  (Δ ${scoreStr})`);
      }
      if (safeKw.length > 0) {
        console.log(`  ${pad("KW Safe:")}  ${cl(C.green, safeKw.join(", "))}`);
      }
    }

    // ── Gemini scene text (first 120 chars) ───────────────────────────────
    const sceneText = detection.gemini_scene_text;
    if (sceneText) {
      const lines = sceneText.match(/.{1,90}/g) || [];
      console.log(`  ${pad("Scene:")}  ${cl(C.cyan, lines[0] || "")}`);
      if (lines[1]) console.log(`  ${" ".repeat(16)} ${cl(C.cyan, lines[1])}`);
    }

    // ── Save & footer ────────────────────────────────────────────────────
    const detectionPath = await saveDetection(detection, cameraId, timestamp);
    const rel = path.relative(__dirname, detectionPath).replace(/\\/g, "/");
    console.log(`  ${pad("Saved:")}  ${cl(C.dim, rel)}`);

    if (!safe) {
      console.log(cl(C.red, DLINE));
    } else {
      console.log(cl(C.dim, LINE));
    }

  } catch (err) {
    console.log(cl(C.yellow, `  ⚠️  Inference error (non-fatal): ${err.message}`));
    console.log(cl(C.dim, LINE));
  }

  return filename;
}

function handleMultipartFrame(req, res, headers) {
  const bb = busboy({
    headers: req.headers,
    limits: { fileSize: MAX_BODY_BYTES, files: 1 },
  });
  let camera_id;
  let timestamp;
  let fileBuf = null;

  bb.on("field", (name, val) => {
    if (name === "camera_id") camera_id = val;
    if (name === "timestamp") timestamp = val;
  });

  bb.on("file", (name, file, info) => {
    if (name !== "frame") {
      file.resume();
      return;
    }
    const chunks = [];
    file.on("data", (d) => chunks.push(d));
    file.on("end", () => {
      fileBuf = Buffer.concat(chunks);
    });
  });

  bb.on("finish", async () => {
    try {
      if (!camera_id || !timestamp || !fileBuf || fileBuf.length === 0) {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: false,
            error: "missing camera_id, timestamp, or frame file",
          })
        );
        return;
      }
      await saveFrameBuffer(fileBuf, camera_id, timestamp);
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    } catch (e) {
      console.error(e);
      res.writeHead(500, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "server error" }));
    }
  });

  bb.on("error", (err) => {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "upload error" }));
    }
  });

  req.pipe(bb);
}

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(OUTPUTS_DIR, { recursive: true });

const server = http.createServer(async (req, res) => {
  const peer = req.socket.remoteAddress || "";
  const clientIp = peer.replace(/^::ffff:/, "") || "?";
  const url = new URL(req.url || "/", `http://127.0.0.1`);
  const isFramePost = req.method === "POST" && url.pathname === "/api/frame";
  if (!isFramePost) {
    console.log(`[req] ${req.method} ${req.url || "/"} ← ${clientIp}`);
  }

  const headers = { ...corsHeaders() };

  if (req.method === "OPTIONS") {
    res.writeHead(204, headers);
    res.end();
    return;
  }

  try {
    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, service: "person1-ingest" }));
      return;
    }

    if (req.method === "GET") {
      await serveMobileStatic(res, url);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/frame") {
      const contentType = (req.headers["content-type"] || "").toLowerCase();

      if (contentType.includes("multipart/form-data")) {
        handleMultipartFrame(req, res, headers);
        return;
      }

      if (!contentType.includes("application/json")) {
        res.writeHead(415, { ...headers, "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: false,
            error: "use application/json or multipart/form-data",
          })
        );
        return;
      }

      const raw = await readBody(req);
      const body = JSON.parse(raw.toString("utf8"));
      const { camera_id, timestamp, image_jpeg_base64 } = body;
      if (!camera_id || !timestamp || !image_jpeg_base64) {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "missing fields" }));
        return;
      }
      const buf = Buffer.from(image_jpeg_base64, "base64");
      if (buf.length === 0) {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "empty image" }));
        return;
      }
      await saveFrameBuffer(buf, camera_id, timestamp);
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404, { ...headers, "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "not found" }));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { ...headers, "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "server error" }));
  }
});

function isProbablyLanIp(ip) {
  if (!ip || typeof ip !== "string") return false;
  if (ip.startsWith("10.")) return true;
  if (ip.startsWith("192.168.")) return true;
  const m = /^172\.(\d+)\./.exec(ip);
  if (m) {
    const second = parseInt(m[1], 10);
    return second >= 16 && second <= 31;
  }
  return false;
}

/** 100.64.0.0/10 — some home routers / ISPs assign LAN addresses here (same as “IP address” in Wi‑Fi Details). */
function isSharedAddressSpace100(ip) {
  if (!ip || typeof ip !== "string" || !ip.startsWith("100.")) return false;
  const second = parseInt(ip.split(".")[1], 10);
  return second >= 64 && second <= 127;
}

function printIphoneTestUrls(port) {
  const nets = os.networkInterfaces();
  const entries = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const v4 = net.family === "IPv4" || net.family === 4;
      if (v4 && !net.internal) {
        entries.push({ address: net.address, name });
      }
    }
  }

  const lanFirst = [...entries].sort((a, b) => {
    const score = (addr) => {
      if (isProbablyLanIp(addr)) return 0;
      if (isSharedAddressSpace100(addr)) return 1;
      return 2;
    };
    const pa = score(a.address);
    const pb = score(b.address);
    if (pa !== pb) return pa - pb;
    return String(a.address).localeCompare(String(b.address));
  });

  if (!lanFirst.length) {
    console.log("No LAN IPv4 found — connect Wi‑Fi/Ethernet, then restart the server.");
    return;
  }

  console.log(
    "Use the IP that matches Wi‑Fi → Details → IP address (192.168.x, 10.x, or 100.x — all can be valid):"
  );
  lanFirst.forEach(({ address, name }) => {
    let tag = `(${name})`;
    if (isProbablyLanIp(address)) {
      tag += " — typical home LAN";
    } else if (isSharedAddressSpace100(address)) {
      tag +=
        " — 100.x LAN is common on some routers; use it if Wi‑Fi Details shows this. iPhone must be on same Wi‑Fi (IP usually 100.xxx.x.x too).";
    } else {
      tag += " — if this is Tailscale/VPN only, iPhone on plain Wi‑Fi may not reach it; use Wi‑Fi IP from Details.";
    }
    console.log(`  http://${address}:${port}/health  ${tag}`);
  });
  console.log(
    "On Mac: System Settings → Wi‑Fi → your network → Details → copy “IP Address” (use that host in Safari on the iPhone)."
  );
}

server.listen(PORT, "0.0.0.0", () => {
  const geminiStatus = process.env.GEMINI_API_KEY
    ? cl(C.green, "✅ API key loaded — Gemini Vision 🧠 active")
    : cl(C.yellow, "⚠️  No API key — using CV rules fallback 🔧");

  console.log("\n" + cl(C.cyan + C.bold, DLINE));
  console.log(cl(C.cyan + C.bold, "  🚔  IndyVerse Response — AI Emergency Coordination Backend"));
  console.log(cl(C.cyan + C.bold, DLINE));
  console.log(`  ${cl(C.dim, "Port:    ")} ${cl(C.bold, String(PORT))}`);
  console.log(`  ${cl(C.dim, "Uploads: ")} ${UPLOADS_DIR}`);
  console.log(`  ${cl(C.dim, "Gemini:  ")} ${geminiStatus}`);
  console.log(cl(C.dim, LINE));
  printIphoneTestUrls(PORT);
  console.log(cl(C.dim, "\n  Tip: watch for ✅ SAFE / 🚨 DANGER lines as frames arrive."));
  console.log(cl(C.dim, "  If iPhone times out: Firewall → allow Node, or: ngrok http " + PORT));
  console.log(cl(C.cyan, DLINE) + "\n");
});

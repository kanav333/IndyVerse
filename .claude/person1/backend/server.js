/**
 * Person1 backend — health check + frame ingestion to disk.
 * - POST /api/frame — JSON { camera_id, timestamp, image_jpeg_base64 }
 * - POST /api/frame — multipart/form-data (fields: camera_id, timestamp; file field: frame)
 * - POST /api/clip — JSON { camera_id, timestamp, codec?, video_base64 } (smooth danger clip from mobile)
 * - WebSocket /ws?camera_id=… — pushes { type: "danger_detected", camera_id, timestamp }
 * Saves JPEGs under uploads/; inference later (no ML here).
 */

const http = require("node:http");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");
const fsp = require("node:fs/promises");
const busboy = require("busboy");
const { spawn } = require("node:child_process");
const { WebSocketServer } = require("ws");

const ms = require("./mediasoupService.js");
const { startFrameSampler } = require("./frameSampler.js");

// Load OPENAI_API_KEY from person1/ml/.env if not already in environment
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
const CLIP_MAX_BYTES = 5 * 1024 * 1024;
const CLIP_RATE_LIMIT_MS = 10_000;
const FFMPEG_FALLBACK_MS = 8_000;
const RECENT_DANGER_TTL_MS = 30_000;
const PERSON2_BACKEND_URL = process.env.PERSON2_BACKEND_URL || "http://localhost:3001";

const UPLOADS_DIR = path.join(__dirname, "uploads");
const MOBILE_DIR = path.join(__dirname, "..", "mobile");
const OUTPUTS_DIR = path.join(__dirname, "..", "outputs", "predictions");

let frameSeq = 0;

// ─── Rolling frame buffer (last ~20 frames ≈ 10 s at 500 ms/frame) ──────────
const FRAME_BUFFER_MAX = 20;
const frameBuffer = [];          // [{path, cameraId, timestamp}, …]
const CLIPS_TMP_DIR = path.join(__dirname, "uploads", "clips-tmp");
fs.mkdirSync(CLIPS_TMP_DIR, { recursive: true });

/** camera_id → last danger detection payload + time (for /api/clip + FFmpeg fallback) */
const recentDangerByCamera = new Map();
/** camera_id → true after smooth clip forwarded to Person2 */
const smoothClipReceivedByCamera = new Map();
/** camera_id → NodeJS.Timeout for delayed FFmpeg clip */
const ffmpegFallbackTimers = new Map();
/** camera_id → last /api/clip upload time (rate limit) */
const lastClipUploadByCamera = new Map();
/** camera_id → Set<WebSocket> */
const wsClientsByCamera = new Map();

const USE_WEBRTC = process.env.USE_WEBRTC !== "0";
let webrtcReady = false;
const frameSamplersByCamera = new Map();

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
 * Primary: OpenAI GPT-4o Vision (when OPENAI_API_KEY set).
 * Fallback: YOLOv8 + MediaPipe + optical-flow rule engine.
 */
function runMockInference(framePath, cameraId, timestamp) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, "..", "ml", "scripts", "cv_infer.py");

    // Forward OPENAI_API_KEY into the Python child process
    const childEnv = {
      ...process.env,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",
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
      const text = data.toString();
      stderr += text;
      // Stream Python stderr live so OpenAI output is always visible
      text.split("\n").forEach((line) => {
        const t = line.trim();
        if (!t) return;
        // Suppress noisy library warnings
        if (t.includes("NotOpenSSLWarning") || t.includes("FutureWarning") ||
            t.includes("urllib3") || t.includes("_python_version_support") ||
            t.includes("warnings.warn") || t.includes("site-packages")) return;
        const isGemini = t.startsWith("openai") || t.startsWith("gemini") || t.startsWith("cv_infer") || t.startsWith("smoother") || t.startsWith("fusion");
        const color = isGemini ? C.cyan : C.dim;
        process.stdout.write(`  ${cl(color, t)}\n`);
      });
    });

    // 30s timeout — OpenAI Vision network round-trip + YOLO/MediaPipe load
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

/**
 * Transform Person 1 detection schema to Person 2 expected schema.
 * Main differences:
 *   is_danger (boolean) -> safety ("safe" | "danger")
 *   reason, severity, motion_score now forwarded so the dashboard card shows them.
 */
function transformDetectionForPerson2(detection) {
  const ga = detection.gemini_analysis || {};

  // Pull the best available reason text from the detection payload
  const reason =
    ga.reason ||
    detection.reason ||
    detection.gemini_summary ||
    "";

  // Pull severity from ML output (OpenAI/Gemini already scored it)
  const severity_hint =
    ga.severity ||
    detection.severity ||
    "";

  // Pull the motion score produced by json_builder / fusion engine
  const motion_score =
    typeof detection.motion_score === "number"
      ? detection.motion_score
      : undefined;

  const payload = {
    camera_id: detection.camera_id,
    timestamp: detection.timestamp,
    safety: detection.is_danger ? "danger" : "safe",
    event_type: detection.event_type,
    confidence: detection.confidence,
    audio_distress: Boolean(detection.audio_distress),
    motionless_duration: Number(detection.motionless_duration) || 0,
    summary: detection.gemini_scene_text || detection.gemini_summary || detection.summary || "",
    reason,
    severity_hint,
  };

  if (motion_score !== undefined) payload.motion_score = motion_score;

  console.log(
    `  [p1→p2] detection forwarded: event=${detection.event_type} ` +
    `safety=${payload.safety} sev=${severity_hint} conf=${detection.confidence}`
  );

  return payload;
}

/**
 * Forward detection to Person 2 backend incident engine.
 * Non-blocking - logs error but does not crash Person 1 if Person 2 is unreachable.
 */
async function forwardDetectionToPerson2(detection, clipBase64 = null) {
  const transformed = transformDetectionForPerson2(detection);
  if (clipBase64) transformed.clip_base64 = clipBase64;
  const url = `${PERSON2_BACKEND_URL}/api/detections`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(transformed),
      signal: AbortSignal.timeout(10000), // 10s timeout
    });

    if (response.ok) {
      console.log(cl(C.green, `  ✓ Forwarded to Person 2: ${response.status} OK`));
    } else {
      const text = await response.text().catch(() => "");
      console.log(cl(C.yellow, `  ⚠️  Person 2 responded ${response.status}: ${text.slice(0, 100)}`));
    }
  } catch (err) {
    console.log(cl(C.yellow, `  ⚠️  Failed to forward to Person 2: ${err.message}`));
  }
}

function notifyDangerDetected(cameraId, timestamp) {
  const set = wsClientsByCamera.get(cameraId);
  if (!set || set.size === 0) return;
  const payload = JSON.stringify({
    type: "danger_detected",
    camera_id: cameraId,
    timestamp: String(timestamp),
  });
  for (const ws of set) {
    if (ws.readyState === 1) ws.send(payload);
  }
}

function scheduleFfmpegFallback(cameraId) {
  const prev = ffmpegFallbackTimers.get(cameraId);
  if (prev) clearTimeout(prev);
  const t = setTimeout(() => {
    ffmpegFallbackTimers.delete(cameraId);
    if (smoothClipReceivedByCamera.get(cameraId)) return;
    const entry = recentDangerByCamera.get(cameraId);
    if (!entry || Date.now() - entry.at > 60000) return;
    void (async () => {
      try {
        const clip = await buildDangerClip();
        if (clip) {
          await forwardDetectionToPerson2(entry.detection, clip);
          console.log(
            cl(
              C.cyan,
              `  🎬 FFmpeg fallback clip attached (${(clip.length * 0.75 / 1024).toFixed(0)} KB)`
            )
          );
        }
      } catch (clipErr) {
        console.log(cl(C.yellow, `  ⚠️  FFmpeg fallback failed: ${clipErr.message}`));
      }
    })();
  }, FFMPEG_FALLBACK_MS);
  ffmpegFallbackTimers.set(cameraId, t);
}

function isLikelyMp4(buf) {
  if (!buf || buf.length < 16) return false;
  for (let i = 0; i <= Math.min(buf.length - 8, 64); i++) {
    if (
      buf[i] === 0x66 &&
      buf[i + 1] === 0x74 &&
      buf[i + 2] === 0x79 &&
      buf[i + 3] === 0x70
    ) {
      return true;
    }
  }
  return false;
}

function isLikelyWebm(buf) {
  return (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  );
}

/**
 * Transcode arbitrary browser chunk stream / WebM to H.264 MP4 (base64).
 * 10s timeout; rejects on failure.
 */
function convertVideoBufferToMp4Base64(inputBuf, ext = "webm") {
  return new Promise((resolve, reject) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const inPath = path.join(CLIPS_TMP_DIR, `clip_in_${id}.${ext}`);
    const outPath = path.join(CLIPS_TMP_DIR, `clip_out_${id}.mp4`);

    fsp
      .writeFile(inPath, inputBuf)
      .then(() => {
        const ffmpeg = spawn("ffmpeg", [
          "-y",
          "-i",
          inPath,
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          outPath,
        ]);
        let stderr = "";
        ffmpeg.stderr.on("data", (d) => {
          stderr += d.toString();
        });
        const to = setTimeout(() => {
          ffmpeg.kill("SIGKILL");
          reject(new Error("ffmpeg transcode timeout (10s)"));
        }, 10000);

        ffmpeg.on("close", (code) => {
          clearTimeout(to);
          fsp.unlink(inPath).catch(() => {});
          if (code !== 0) {
            fsp.unlink(outPath).catch(() => {});
            reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-120)}`));
            return;
          }
          fsp
            .readFile(outPath)
            .then((b) => {
              fsp.unlink(outPath).catch(() => {});
              resolve(b.toString("base64"));
            })
            .catch(reject);
        });
        ffmpeg.on("error", (err) => {
          clearTimeout(to);
          fsp.unlink(inPath).catch(() => {});
          reject(err);
        });
      })
      .catch(reject);
  });
}

async function prepareClipBase64ForPerson2(buf, codecHint) {
  if (isLikelyMp4(buf)) {
    return buf.toString("base64");
  }
  if (isLikelyWebm(buf) || /webm/i.test(String(codecHint || ""))) {
    try {
      return await convertVideoBufferToMp4Base64(buf, "webm");
    } catch (e) {
      console.log(
        cl(C.yellow, `  ⚠️  WebM→MP4 failed, forwarding WebM bytes as-is: ${e.message}`)
      );
      return buf.toString("base64");
    }
  }
  try {
    return await convertVideoBufferToMp4Base64(buf, "mkv");
  } catch (e) {
    console.log(cl(C.yellow, `  ⚠️  Transcode failed: ${e.message}`));
    return buf.toString("base64");
  }
}

// ─── Live frame relay — POST thumbnail to Person2 (fire-and-forget) ─────────
function relayFrameToPerson2(buf, cameraId, timestamp) {
  const sharp = (() => { try { return require("sharp"); } catch { return null; } })();
  const resize = sharp
    ? sharp(buf).resize({ width: 320 }).jpeg({ quality: 60 }).toBuffer()
    : Promise.resolve(buf);

  resize
    .then((thumb) => {
      const payload = JSON.stringify({
        camera_id: cameraId,
        timestamp,
        image_base64: thumb.toString("base64"),
      });
      return fetch(`${PERSON2_BACKEND_URL}/api/camera/frame`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        signal: AbortSignal.timeout(3000),
      });
    })
    .catch(() => { /* non-blocking */ });
}

// ─── ffmpeg clip compilation — stitch buffered frames into an MP4 ────────────
function buildDangerClip() {
  return new Promise((resolve, reject) => {
    if (frameBuffer.length < 2) {
      resolve(null);
      return;
    }

    const listPath = path.join(CLIPS_TMP_DIR, `list_${Date.now()}.txt`);
    const outPath  = path.join(CLIPS_TMP_DIR, `clip_${Date.now()}.mp4`);

    // Repeat last file so ffmpeg renders the final frame's duration
    const lastLine = `file '${frameBuffer[frameBuffer.length - 1].path.replace(/'/g, "'\\''")}'`;
    const concatContent = frameBuffer
      .map((f) => `file '${f.path.replace(/'/g, "'\\''")}'\\nduration 0.5`)
      .join("\\n") + "\\n" + lastLine;

    fsp.writeFile(listPath, concatContent.replace(/\\n/g, "\n"))
      .then(() => {
        const ffmpeg = spawn("ffmpeg", [
          "-f", "concat", "-safe", "0", "-i", listPath,
          "-vf", "scale=640:-2",
          "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28",
          "-pix_fmt", "yuv420p", "-movflags", "+faststart",
          "-y", outPath,
        ]);

        let stderr = "";
        ffmpeg.stderr.on("data", (d) => { stderr += d.toString(); });

        const timeout = setTimeout(() => {
          ffmpeg.kill();
          reject(new Error("ffmpeg timeout (15s)"));
        }, 15000);

        ffmpeg.on("close", (code) => {
          clearTimeout(timeout);
          fsp.unlink(listPath).catch(() => {});
          if (code !== 0) {
            fsp.unlink(outPath).catch(() => {});
            reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-200)}`));
            return;
          }
          fsp.readFile(outPath)
            .then((mp4Buf) => {
              fsp.unlink(outPath).catch(() => {});
              resolve(mp4Buf.toString("base64"));
            })
            .catch(reject);
        });

        ffmpeg.on("error", (err) => {
          clearTimeout(timeout);
          fsp.unlink(listPath).catch(() => {});
          reject(err);
        });
      })
      .catch(reject);
  });
}

async function runPipelineAfterSave(filepath, cameraId, timestamp, options = {}) {
  const relayThumbnail = options.relayThumbnail !== false;
  let imageBytes = 0;
  try {
    imageBytes = (await fsp.stat(filepath)).size;
  } catch (_) {
    imageBytes = 0;
  }

  frameBuffer.push({ path: filepath, cameraId, timestamp });
  while (frameBuffer.length > FRAME_BUFFER_MAX) frameBuffer.shift();

  if (relayThumbnail) {
    const buf = await fsp.readFile(filepath);
    relayFrameToPerson2(buf, cameraId, timestamp);
  }

  logFrameHeader({
    cameraId,
    timestamp,
    imageBytes,
    frameNum: frameSeq,
  });

  try {
    const detection = await runMockInference(filepath, cameraId, timestamp);

    const safe     = isSafeEventType(detection.event_type);
    const engine   = detection.model_version || "unknown";
    const isGemini = engine.includes("openai") || engine.includes("gemini");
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
      ? `OpenAI 🧠 + CV 🔧 fused (${engine})`
      : isGemini
        ? `OpenAI 🧠 (${engine})`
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

    // ── Person 2: danger without clip first → mobile /api/clip (smooth) or FFmpeg fallback (~8s) ──
    if (!safe) {
      recentDangerByCamera.set(cameraId, { detection, at: Date.now() });
      smoothClipReceivedByCamera.set(cameraId, false);
      await forwardDetectionToPerson2(detection, null);
      notifyDangerDetected(cameraId, detection.timestamp);
      scheduleFfmpegFallback(cameraId);
    } else {
      await forwardDetectionToPerson2(detection, null);
    }

    if (!safe) {
      console.log(cl(C.red, DLINE));
    } else {
      console.log(cl(C.dim, LINE));
    }

  } catch (err) {
    console.log(cl(C.yellow, `  ⚠️  Inference error (non-fatal): ${err.message}`));
    console.log(cl(C.dim, LINE));
  }
}

async function saveFrameBuffer(buf, cameraId, timestamp) {
  const filename = nextFrameFilename(cameraId, timestamp);
  const filepath = path.join(UPLOADS_DIR, filename);
  await fsp.writeFile(filepath, buf);
  await runPipelineAfterSave(filepath, cameraId, timestamp, { relayThumbnail: true });
  return filename;
}

async function handleWebRtcFrameFile(latestPath, cameraId) {
  const ts = new Date().toISOString();
  const filename = nextFrameFilename(cameraId, ts);
  const filepath = path.join(UPLOADS_DIR, filename);
  await fsp.copyFile(latestPath, filepath);
  await runPipelineAfterSave(filepath, cameraId, ts, { relayThumbnail: false });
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
    if (req.method === "POST" && url.pathname === "/api/clip") {
      const contentType = (req.headers["content-type"] || "").toLowerCase();
      if (!contentType.includes("application/json")) {
        res.writeHead(415, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "application/json required" }));
        return;
      }
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw.toString("utf8"));
      } catch {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid json" }));
        return;
      }
      const { camera_id, timestamp, codec, video_base64 } = body;
      if (!camera_id || !video_base64 || typeof video_base64 !== "string") {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "missing camera_id or video_base64" }));
        return;
      }
      let buf;
      try {
        buf = Buffer.from(video_base64, "base64");
      } catch {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid base64" }));
        return;
      }
      if (buf.length > CLIP_MAX_BYTES) {
        res.writeHead(413, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "clip too large (max 5MB decoded)" }));
        return;
      }
      if (buf.length === 0) {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "empty clip" }));
        return;
      }
      const last = lastClipUploadByCamera.get(camera_id) || 0;
      if (Date.now() - last < CLIP_RATE_LIMIT_MS) {
        res.writeHead(429, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "rate limited (1 clip / 10s)" }));
        return;
      }
      const entry = recentDangerByCamera.get(camera_id);
      if (!entry || Date.now() - entry.at > RECENT_DANGER_TTL_MS) {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "no recent danger for this camera" }));
        return;
      }
      const clipB64 = await prepareClipBase64ForPerson2(buf, codec);
      await forwardDetectionToPerson2(entry.detection, clipB64);
      smoothClipReceivedByCamera.set(camera_id, true);
      lastClipUploadByCamera.set(camera_id, Date.now());
      const tm = ffmpegFallbackTimers.get(camera_id);
      if (tm) {
        clearTimeout(tm);
        ffmpegFallbackTimers.delete(camera_id);
      }
      console.log(
        cl(
          C.green,
          `  ✓ Smooth clip ingested for ${camera_id} (${(buf.length / 1024).toFixed(0)} KB raw)`
        )
      );
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, timestamp: timestamp || null }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "person1-ingest",
          webrtc: webrtcReady,
          announcedIp: webrtcReady ? ms.getAnnouncedIp() : null,
        })
      );
      return;
    }

    const isWebrtcPath = url.pathname.startsWith("/api/webrtc/");
    if (isWebrtcPath && !webrtcReady) {
      res.writeHead(503, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "WebRTC unavailable" }));
      return;
    }

    if (webrtcReady && req.method === "GET" && url.pathname === "/api/webrtc/rtpCapabilities") {
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify(ms.getRouterRtpCapabilities()));
      return;
    }

    if (webrtcReady && req.method === "GET" && url.pathname === "/api/webrtc/config") {
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ announcedIp: ms.getAnnouncedIp(), port: PORT }));
      return;
    }

    if (webrtcReady && req.method === "GET" && url.pathname === "/api/webrtc/producer") {
      const cam = url.searchParams.get("camera_id") || "iphone_cam_1";
      const producerId = ms.getProducerIdForCamera(cam);
      res.writeHead(200, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ producerId, camera_id: cam }));
      return;
    }

    if (webrtcReady && req.method === "POST" && url.pathname.startsWith("/api/webrtc/")) {
      const contentType = (req.headers["content-type"] || "").toLowerCase();
      if (!contentType.includes("application/json")) {
        res.writeHead(415, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "application/json required" }));
        return;
      }
      const raw = await readBody(req);
      let body;
      try {
        body = JSON.parse(raw.toString("utf8"));
      } catch {
        res.writeHead(400, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "invalid json" }));
        return;
      }
      try {
        if (url.pathname === "/api/webrtc/createTransport") {
          const t = await ms.createWebRtcTransport();
          res.writeHead(200, { ...headers, "Content-Type": "application/json" });
          res.end(JSON.stringify(t));
          return;
        }
        if (url.pathname === "/api/webrtc/connectTransport") {
          await ms.connectWebRtcTransport(body);
          res.writeHead(200, { ...headers, "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        if (url.pathname === "/api/webrtc/produce") {
          const result = await ms.produce(body);
          if (body.kind === "video" && body.appData && body.appData.cameraId) {
            const cameraId = String(body.appData.cameraId);
            const prev = frameSamplersByCamera.get(cameraId);
            if (prev) {
              try {
                prev.close();
              } catch (_) {}
              frameSamplersByCamera.delete(cameraId);
            }
            const prod = ms.getProducerById(result.id);
            if (prod) {
              startFrameSampler({
                router: ms.getRouter(),
                producer: prod,
                cameraId,
                uploadsDir: UPLOADS_DIR,
                onFrameFile: handleWebRtcFrameFile,
              })
                .then(({ close }) => {
                  frameSamplersByCamera.set(cameraId, { close });
                })
                .catch((err) => console.error("[frameSampler]", err));
            }
          }
          res.writeHead(200, { ...headers, "Content-Type": "application/json" });
          res.end(JSON.stringify(result));
          return;
        }
        if (url.pathname === "/api/webrtc/consume") {
          const result = await ms.consume(body);
          res.writeHead(200, { ...headers, "Content-Type": "application/json" });
          res.end(JSON.stringify(result));
          return;
        }
      } catch (err) {
        console.error(err);
        res.writeHead(500, { ...headers, "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: err.message || "webrtc error" }));
        return;
      }
      res.writeHead(404, { ...headers, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "unknown webrtc route" }));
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

const wss = new WebSocketServer({ server, path: "/ws" });
wss.on("connection", (ws, req) => {
  try {
    const host = req.headers.host || "127.0.0.1";
    const url = new URL(req.url || "/", `http://${host}`);
    const cameraId = url.searchParams.get("camera_id") || "iphone_cam_1";
    if (!wsClientsByCamera.has(cameraId)) wsClientsByCamera.set(cameraId, new Set());
    wsClientsByCamera.get(cameraId).add(ws);
    ws.on("close", () => {
      const set = wsClientsByCamera.get(cameraId);
      if (!set) return;
      set.delete(ws);
      if (set.size === 0) wsClientsByCamera.delete(cameraId);
    });
    ws.on("error", () => {});
  } catch (e) {
    console.warn("WebSocket connection handler error", e);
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

(async () => {
  if (USE_WEBRTC) {
    try {
      await ms.initMediasoup();
      webrtcReady = true;
      console.log(
        cl(C.green, `  WebRTC: mediasoup ready — announced ICE IP: ${ms.getAnnouncedIp()}`)
      );
    } catch (e) {
      console.warn(cl(C.yellow, `  WebRTC init failed (JPEG /api/frame still works): ${e.message}`));
    }
  }

  server.listen(PORT, "0.0.0.0", () => {
    const geminiStatus = process.env.OPENAI_API_KEY
      ? cl(C.green, "✅ API key loaded — OpenAI GPT-4o Vision 🧠 active")
      : cl(C.yellow, "⚠️  No API key — using CV rules fallback 🔧");

    console.log("\n" + cl(C.cyan + C.bold, DLINE));
    console.log(cl(C.cyan + C.bold, "  🚔  IndyVerse Response — AI Emergency Coordination Backend"));
    console.log(cl(C.cyan + C.bold, DLINE));
    console.log(`  ${cl(C.dim, "Port:    ")} ${cl(C.bold, String(PORT))}`);
    console.log(`  ${cl(C.dim, "Uploads: ")} ${UPLOADS_DIR}`);
    console.log(`  ${cl(C.dim, "WebRTC:  ")} ${webrtcReady ? cl(C.green, "on") : cl(C.dim, "off")}`);
    console.log(`  ${cl(C.dim, "OpenAI:  ")} ${geminiStatus}`);
    console.log(cl(C.dim, LINE));
    printIphoneTestUrls(PORT);
    console.log(cl(C.dim, "\n  Tip: watch for ✅ SAFE / 🚨 DANGER lines as frames arrive."));
    console.log(cl(C.dim, "  If iPhone times out: Firewall → allow Node, or: ngrok http " + PORT));
    console.log(cl(C.cyan, DLINE) + "\n");
  });
})();

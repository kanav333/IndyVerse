/**
 * Sample JPEG frames from a mediasoup video Producer via PlainTransport → FFmpeg (RTP).
 */
"use strict";

const { spawn } = require("node:child_process");
const fsp = require("node:fs/promises");
const path = require("node:path");

async function startFrameSampler(opts) {
  const { router, producer, cameraId, uploadsDir, onFrameFile } = opts;

  if (producer.kind !== "video") {
    return { close: () => {} };
  }

  const rtpPort = 22000 + Math.floor(Math.random() * 2000);
  const rtcpPort = rtpPort + 1;

  const plainTransport = await router.createPlainTransport({
    listenIp: { ip: "127.0.0.1", announcedIp: "127.0.0.1" },
    rtcpMux: false,
    comedia: false,
  });

  const consumer = await plainTransport.consume({
    producerId: producer.id,
    rtpCapabilities: router.rtpCapabilities,
    paused: false,
  });

  const sdpPath = path.join(uploadsDir, `webrtc_${sanitize(cameraId)}.sdp`);
  const sdpContent = buildVideoSdpFromConsumer(consumer, rtpPort, rtcpPort);
  await fsp.writeFile(sdpPath, sdpContent);

  const outPath = path.join(uploadsDir, `webrtc_${sanitize(cameraId)}_latest.jpg`);

  const ffmpeg = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-protocol_whitelist",
      "file,rtp,udp",
      "-fflags",
      "nobuffer",
      "-i",
      sdpPath,
      "-an",
      "-vf",
      "fps=1/2",
      "-q:v",
      "4",
      "-update",
      "1",
      "-y",
      outPath,
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
  );

  ffmpeg.stderr.on("data", (d) => {
    const t = d.toString();
    if (t.includes("Error") || t.includes("error")) console.error("[ffmpeg]", t.trim());
  });

  await new Promise((r) => setTimeout(r, 400));

  await plainTransport.connect({
    ip: "127.0.0.1",
    port: rtpPort,
    rtcpPort,
  });

  let closed = false;
  let tick = null;

  tick = setInterval(() => {
    if (closed) return;
    void (async () => {
      try {
        const st = await fsp.stat(outPath);
        if (st.size > 500) await onFrameFile(outPath, cameraId);
      } catch {
        /* file not ready */
      }
    })();
  }, 2000);

  const close = () => {
    closed = true;
    if (tick) clearInterval(tick);
    tick = null;
    try {
      ffmpeg.kill("SIGKILL");
    } catch (_) {}
    try {
      consumer.close();
    } catch (_) {}
    try {
      plainTransport.close();
    } catch (_) {}
    fsp.unlink(sdpPath).catch(() => {});
  };

  ffmpeg.on("close", () => {
    if (!closed) console.warn("[frameSampler] ffmpeg exited early");
  });

  return { close };
}

function sanitize(s) {
  return String(s).replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80);
}

function buildVideoSdpFromConsumer(consumer, rtpPort, rtcpPort) {
  const codec = consumer.rtpParameters.codecs.find((c) =>
    c.mimeType.toLowerCase().startsWith("video/")
  );
  if (!codec) throw new Error("no video codec in consumer");
  const pt = codec.payloadType;
  const mimeShort = codec.mimeType.split("/")[1];
  const rate = codec.clockRate;
  const parts = [];
  if (codec.parameters && Object.keys(codec.parameters).length) {
    const fmtp = Object.entries(codec.parameters)
      .map(([k, v]) => `${k}=${v}`)
      .join(";");
    parts.push(`a=fmtp:${pt} ${fmtp}`);
  }
  const lines = [
    "v=0",
    "o=- 0 0 IN IP4 127.0.0.1",
    "s=mediasoup",
    "c=IN IP4 127.0.0.1",
    "t=0 0",
    `m=video ${rtpPort} RTP/AVP ${pt}`,
    `a=rtcp:${rtcpPort} IN IP4 127.0.0.1`,
    `a=rtpmap:${pt} ${mimeShort}/${rate}`,
    ...parts,
    "a=recvonly",
  ];
  return lines.join("\r\n") + "\r\n";
}

module.exports = { startFrameSampler };

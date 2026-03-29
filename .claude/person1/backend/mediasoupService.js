/**
 * mediasoup SFU — one Router, WebRTC transports, producer per camera_id, consume for dashboard.
 */
"use strict";

const mediasoup = require("mediasoup");
const os = require("node:os");

let worker = null;
let router = null;
let announcedIp = "127.0.0.1";

const transports = new Map();
const producersByCamera = new Map();

const mediaCodecs = [
  { kind: "audio", mimeType: "audio/opus", clockRate: 48000, channels: 2 },
  { kind: "video", mimeType: "video/VP8", clockRate: 90000, parameters: {} },
  {
    kind: "video",
    mimeType: "video/H264",
    clockRate: 90000,
    parameters: {
      "packetization-mode": 1,
      "profile-level-id": "42e01f",
      "level-asymmetry-allowed": 1,
    },
  },
];

function pickLanIPv4() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const v4 = net.family === "IPv4" || net.family === 4;
      if (v4 && !net.internal) candidates.push(net.address);
    }
  }
  const score = (a) =>
    a.startsWith("192.168.") || a.startsWith("10.") ? 0 : a.startsWith("100.") ? 1 : 2;
  candidates.sort((a, b) => score(a) - score(b));
  return candidates[0] || "127.0.0.1";
}

async function initMediasoup(options = {}) {
  announcedIp = options.announcedIp || process.env.MEDIASOUP_ANNOUNCED_IP || pickLanIPv4();
  const rtcMinPort = Number(process.env.MEDIASOUP_RTC_MIN_PORT) || 40000;
  const rtcMaxPort = Number(process.env.MEDIASOUP_RTC_MAX_PORT) || 49999;

  worker = await mediasoup.createWorker({
    logLevel: "warn",
    rtcMinPort,
    rtcMaxPort,
  });

  router = await worker.createRouter({ mediaCodecs });
  return { worker, router, announcedIp };
}

function getRouterRtpCapabilities() {
  if (!router) throw new Error("mediasoup router not initialized");
  return router.rtpCapabilities;
}

function getAnnouncedIp() {
  return announcedIp;
}

async function createWebRtcTransport() {
  if (!router) throw new Error("mediasoup router not initialized");
  const transport = await router.createWebRtcTransport({
    listenIps: [{ ip: "0.0.0.0", announcedIp }],
    enableUdp: true,
    enableTcp: true,
    preferUdp: true,
    initialAvailableOutgoingBitrate: 1000000,
  });
  transports.set(transport.id, transport);
  return {
    id: transport.id,
    iceParameters: transport.iceParameters,
    iceCandidates: transport.iceCandidates,
    dtlsParameters: transport.dtlsParameters,
  };
}

async function connectWebRtcTransport(p) {
  const transport = transports.get(p.transportId);
  if (!transport) throw new Error("transport not found");
  await transport.connect({ dtlsParameters: p.dtlsParameters });
}

async function produce(p) {
  const transport = transports.get(p.transportId);
  if (!transport) throw new Error("transport not found");
  const producer = await transport.produce({
    kind: p.kind,
    rtpParameters: p.rtpParameters,
    appData: p.appData || {},
  });
  const cameraId =
    typeof p.appData?.cameraId === "string" ? p.appData.cameraId : "iphone_cam_1";
  const prev = producersByCamera.get(cameraId);
  if (prev && prev.id !== producer.id) {
    try {
      prev.close();
    } catch (_) {}
  }
  producersByCamera.set(cameraId, producer);
  return {
    id: producer.id,
    kind: producer.kind,
    rtpParameters: producer.rtpParameters,
  };
}

function getProducerById(producerId) {
  for (const prod of producersByCamera.values()) {
    if (prod.id === producerId) return prod;
  }
  return null;
}

function getProducerIdForCamera(cameraId) {
  const p = producersByCamera.get(cameraId);
  return p ? p.id : null;
}

async function consume(p) {
  if (!router) throw new Error("mediasoup router not initialized");
  const transport = transports.get(p.transportId);
  if (!transport) throw new Error("transport not found");
  if (!getProducerById(p.producerId)) throw new Error("producer not found");

  const consumer = await transport.consume({
    producerId: p.producerId,
    rtpCapabilities: p.rtpCapabilities,
    paused: false,
  });

  return {
    id: consumer.id,
    producerId: p.producerId,
    kind: consumer.kind,
    rtpParameters: consumer.rtpParameters,
    type: consumer.type,
  };
}

function getRouter() {
  return router;
}

module.exports = {
  initMediasoup,
  getRouterRtpCapabilities,
  getAnnouncedIp,
  createWebRtcTransport,
  connectWebRtcTransport,
  produce,
  consume,
  getProducerIdForCamera,
  getProducerById,
  getRouter,
};

#!/usr/bin/env node
/**
 * Minimal Socket.IO client smoke test.
 * Usage: BASE_URL=http://localhost:3001 node scripts/socket-smoke.mjs
 */
import { io } from "socket.io-client";

const base = (process.env.BASE_URL || "http://localhost:3001").replace(/\/$/, "");

const socket = io(base, { transports: ["websocket", "polling"] });

let finished = false;
function finish() {
  if (finished) return;
  finished = true;
  socket.close();
  console.log("verify:socket OK");
  process.exit(0);
}

socket.on("connect", () => {
  console.log("Socket connected", socket.id);
});

socket.on("connect_error", (err) => {
  console.error("connect_error", err.message);
  process.exit(1);
});

socket.on("incident:list", (payload) => {
  const n = Array.isArray(payload) ? payload.length : "?";
  console.log("incident:list length:", n);
  finish();
});

setTimeout(() => {
  console.error("Timeout waiting for incident:list");
  process.exit(1);
}, 8000);

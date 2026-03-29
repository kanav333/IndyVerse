import { Router } from "express";
import type { Server as IoServer } from "socket.io";

export function cameraRouter(io: IoServer) {
  const r = Router();

  /**
   * Person 1 relays every camera frame here so the dashboard can show a live feed.
   * Body: { camera_id, timestamp, image_base64 }
   * No DB write — pure Socket.IO relay.
   */
  r.post("/camera/frame", (req, res) => {
    const { camera_id, timestamp, image_base64 } = req.body ?? {};

    if (
      typeof camera_id !== "string" ||
      typeof image_base64 !== "string" ||
      image_base64.length === 0
    ) {
      res.status(400).json({ error: "camera_id and image_base64 required" });
      return;
    }

    io.emit("camera:frame", { camera_id, timestamp, image_base64 });
    res.status(200).json({ ok: true });
  });

  return r;
}

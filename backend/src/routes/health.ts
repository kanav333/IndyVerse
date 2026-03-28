import { Router } from "express";
import mongoose from "mongoose";
import { isElevenLabsConfigured } from "../config/env.js";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  const db =
    mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  res.json({
    ok: true,
    service: "indyverse-response-backend",
    db,
    elevenlabs: isElevenLabsConfigured() ? "configured" : "disabled",
  });
});

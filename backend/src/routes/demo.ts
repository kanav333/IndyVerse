import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import type { IncidentService } from "../services/incidentService.js";
import { parseDetectionEvent } from "../utils/validation.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function demoRouter(service: IncidentService) {
  const r = Router();

  /** Returns the canonical sample detection JSON (no DB write). */
  r.get("/demo/sample-detection", async (_req, res, next) => {
    try {
      const path = join(__dirname, "..", "data", "sample-detection.json");
      const raw = await readFile(path, "utf-8");
      res.type("json").send(raw);
    } catch (e) {
      next(e);
    }
  });

  /** Runs the sample payload through the same pipeline as POST /api/detections. */
  r.post("/demo/detections", async (_req, res, next) => {
    try {
      const path = join(__dirname, "..", "data", "sample-detection.json");
      const raw = await readFile(path, "utf-8");
      const body = JSON.parse(raw) as unknown;
      const detection = parseDetectionEvent(body);
      const incident = await service.createFromDetection(detection);
      res.status(201).json(incident);
    } catch (e) {
      next(e);
    }
  });

  return r;
}

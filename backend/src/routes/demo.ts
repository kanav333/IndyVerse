import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import type { IncidentService } from "../services/incidentService.js";
import { parseDetectionEvent } from "../utils/validation.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export function demoRouter(service: IncidentService) {
  const r = Router();

  /** Returns the canonical Person 1 sample detection JSON (no DB write). */
  r.get("/demo/sample-detection", async (_req, res, next) => {
    try {
      const path = join(__dirname, "..", "data", "sample-detection.json");
      const raw = await readFile(path, "utf-8");
      res.type("json").send(raw);
    } catch (e) {
      next(e);
    }
  });

  /** Legacy CLAUDE.md sample (no DB write). */
  r.get("/demo/sample-detection-legacy", async (_req, res, next) => {
    try {
      const path = join(__dirname, "..", "data", "sample-detection-legacy.json");
      const raw = await readFile(path, "utf-8");
      res.type("json").send(raw);
    } catch (e) {
      next(e);
    }
  });

  /** Runs sample-detection.json through the same pipeline as POST /api/detections. */
  r.post("/demo/detections", async (_req, res, next) => {
    try {
      const path = join(__dirname, "..", "data", "sample-detection.json");
      const raw = await readFile(path, "utf-8");
      const body = JSON.parse(raw) as unknown;
      const detection = parseDetectionEvent(body);
      const result = await service.ingestDetection(detection);
      if ("ignored" in result && result.ignored) {
        res.status(200).json(result);
        return;
      }
      res.status(201).json(result);
    } catch (e) {
      next(e);
    }
  });

  return r;
}

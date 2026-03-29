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

  /** Seed a healthy camera monitoring card (low severity, no incidents). */
  r.post("/demo/camera-healthy", async (_req, res, next) => {
    try {
      const path = join(__dirname, "..", "data", "sample-detection-camera-healthy.json");
      const raw = await readFile(path, "utf-8");
      const body = JSON.parse(raw) as unknown;
      const detection = parseDetectionEvent(body);
      console.log("[demo/camera-healthy] Seeding camera monitoring state", {
        camera_id: detection.camera_id,
        event_type: detection.event_type,
      });
      const result = await service.ingestDetection(detection);
      if ("ignored" in result && result.ignored) {
        console.log("[demo/camera-healthy] Detection was ignored", result.reason);
        res.status(200).json(result);
        return;
      }
      console.log("[demo/camera-healthy] Camera monitoring card created", {
        incident_id: "incident_id" in result ? result.incident_id : "unknown",
      });
      res.status(201).json(result);
    } catch (e) {
      next(e);
    }
  });

  /** Runs sample-detection-fight.json — staged demo scenario with fight + distress audio. */
  r.post("/demo/fight", async (_req, res, next) => {
    try {
      const path = join(__dirname, "..", "data", "sample-detection-fight.json");
      const raw = await readFile(path, "utf-8");
      const body = JSON.parse(raw) as unknown;
      const detection = parseDetectionEvent(body);
      console.log("[demo/fight] Seeding fight scenario into backend", {
        camera_id: detection.camera_id,
        event_type: detection.event_type,
        confidence: detection.confidence,
      });
      const result = await service.ingestDetection(detection);
      if ("ignored" in result && result.ignored) {
        console.log("[demo/fight] Detection was ignored", result.reason);
        res.status(200).json(result);
        return;
      }
      const incident_id = "incident_id" in result ? result.incident_id : "unknown";
      console.log("[demo/fight] Fight incident created", { incident_id });

      // Attach the pre-recorded voice alert from downloads
      if (incident_id !== "unknown") {
        await service.setVoiceAlertForIncident(incident_id, "/voice/demo-alert.mp3");
      }

      res.status(201).json(result);
    } catch (e) {
      next(e);
    }
  });

  return r;
}

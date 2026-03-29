import { Router } from "express";
import type { IncidentService } from "../services/incidentService.js";
import { parseDetectionEvent } from "../utils/validation.js";

export function detectionsRouter(service: IncidentService) {
  const r = Router();

  /**
   * Person 1: POST body includes safety, summary, event_type (string).
   * Legacy: CLAUDE.md shape without `safety`.
   *
   * curl -s -X POST http://localhost:3001/api/detections -H 'Content-Type: application/json' \
   *   -d '{"camera_id":"iphone_cam_1","timestamp":"2026-03-28T23:10:00Z","safety":"danger","event_type":"collapse_with_bystander_distress","confidence":0.91,"audio_distress":true,"summary":"Possible collapse detected."}'
   */
  r.post("/detections", async (req, res, next) => {
    try {
      const detection = parseDetectionEvent(req.body);
      const clipBase64 =
        typeof req.body?.clip_base64 === "string" ? req.body.clip_base64 : undefined;
      const result = await service.ingestDetection(detection, 0, clipBase64);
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

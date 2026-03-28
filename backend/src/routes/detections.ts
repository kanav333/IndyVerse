import { Router } from "express";
import type { IncidentService } from "../services/incidentService.js";
import { parseDetectionEvent } from "../utils/validation.js";

export function detectionsRouter(service: IncidentService) {
  const r = Router();

  r.post("/detections", async (req, res, next) => {
    try {
      const detection = parseDetectionEvent(req.body);
      const incident = await service.createFromDetection(detection);
      res.status(201).json(incident);
    } catch (e) {
      next(e);
    }
  });

  return r;
}

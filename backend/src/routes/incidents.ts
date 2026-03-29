import { Router } from "express";
import type { IncidentService } from "../services/incidentService.js";
import type { IncidentStatus } from "../types/index.js";

const STATUSES: IncidentStatus[] = [
  "awaiting_review",
  "confirmed",
  "false_positive",
  "escalated",
  "closed",
];

export function incidentsRouter(service: IncidentService) {
  const r = Router();

  r.get("/incidents", async (_req, res, next) => {
    try {
      const list = await service.list();
      res.json(list);
    } catch (e) {
      next(e);
    }
  });

  r.get("/incidents/:id", async (req, res, next) => {
    try {
      const card = await service.getByIncidentId(req.params.id);
      if (!card) {
        res.status(404).json({ error: "Incident not found" });
        return;
      }
      res.json(card);
    } catch (e) {
      next(e);
    }
  });

  r.patch("/incidents/:id/status", async (req, res, next) => {
    try {
      const status = (req.body as { status?: string })?.status;
      if (typeof status !== "string" || !STATUSES.includes(status as IncidentStatus)) {
        res.status(400).json({
          error: `status must be one of: ${STATUSES.join(", ")}`,
        });
        return;
      }
      const card = await service.updateStatus(req.params.id, status as IncidentStatus);
      if (!card) {
        res.status(404).json({ error: "Incident not found" });
        return;
      }
      res.json(card);
    } catch (e) {
      next(e);
    }
  });

  /** Regenerate ElevenLabs MP3 and set `voice_alert_url` (requires API key + voice id). */
  r.post("/incidents/:id/voice", async (req, res, next) => {
    try {
      const card = await service.regenerateVoice(req.params.id);
      if (!card) {
        res.status(404).json({ error: "Incident not found" });
        return;
      }
      res.json(card);
    } catch (e) {
      if (e instanceof Error && e.message === "ElevenLabs not configured") {
        res.status(503).json({ error: e.message });
        return;
      }
      next(e);
    }
  });

  /** Clear all incidents and clips from current session */
  r.delete("/session", async (req, res, next) => {
    try {
      await service.clearSession();
      res.json({ ok: true, message: "Session cleared" });
    } catch (e) {
      next(e);
    }
  });

  return r;
}

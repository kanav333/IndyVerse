import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Server as IoServer } from "socket.io";
import { dangerConfidenceMin, dedupWindowMs } from "../config/detectionPolicy.js";
import { resolvedPublicBaseUrl, isElevenLabsConfigured } from "../config/env.js";
import { voicePublicDir, clipsPublicDir } from "../config/paths.js";
import {
  detectionToIncidentPayload,
  resolveIncidentFields,
} from "../engine/incidentEngine.js";
import { synthesizeIncidentSpeech } from "../integrations/elevenlabs.js";
import { Incident } from "../models/Incident.js";
import type {
  DetectionEvent,
  IncidentCard,
  IncidentSeverity,
  IncidentStatus,
  IngestDetectionResult,
} from "../types/index.js";
import { buildIncidentVoiceScript, buildStatusVoiceScript } from "../utils/voiceScript.js";
import { nextIncidentId } from "../utils/id.js";
import { log } from "../utils/logger.js";

function toCard(doc: InstanceType<typeof Incident>): IncidentCard {
  const j = doc.toJSON() as unknown as IncidentCard;
  return j;
}

export function createIncidentService(io: IoServer) {
  async function emitList(): Promise<void> {
    const list = await Incident.find().sort({ createdAt: -1 }).limit(100).exec();
    const payload = list.map((d) => toCard(d));
    io.emit("incident:list", payload);
  }

  async function tryAttachVoiceForIncident(
    doc: InstanceType<typeof Incident>
  ): Promise<void> {
    if (!isElevenLabsConfigured()) return;
    try {
      const card = toCard(doc);
      const text = buildIncidentVoiceScript(card);
      const buf = await synthesizeIncidentSpeech(text);
      const filename = `${card.incident_id}.mp3`;
      await mkdir(voicePublicDir, { recursive: true });
      await writeFile(join(voicePublicDir, filename), buf);
      const base = resolvedPublicBaseUrl();
      const voice_alert_url = `${base}/voice/${filename}`;
      const updated = await Incident.findOneAndUpdate(
        { incident_id: card.incident_id },
        { voice_alert_url },
        { new: true }
      ).exec();
      if (updated) {
        io.emit("incident:updated", toCard(updated));
        await emitList();
      }
      log.info("ElevenLabs voice saved", { incident_id: card.incident_id });
    } catch (e) {
      log.warn("ElevenLabs voice skipped", {
        incident_id: doc.incident_id,
        err: e instanceof Error ? e.message : e,
      });
    }
  }

  /**
   * Generates a short spoken status-change phrase via ElevenLabs and emits it
   * as an ephemeral socket event. Audio is returned as base64 — not saved to disk.
   */
  async function generateStatusVoiceAlert(
    incident_id: string,
    status: IncidentStatus
  ): Promise<void> {
    if (!isElevenLabsConfigured()) return;
    try {
      const text = buildStatusVoiceScript(status, incident_id);
      log.info("[voice] generating status alert", { incident_id, status, text });
      const buf = await synthesizeIncidentSpeech(text);
      const audio_base64 = buf.toString("base64");
      // Frontend listens for this event and auto-plays the audio
      io.emit("voice:status_alert", { incident_id, status, audio_base64 });
      log.info("[voice] status alert emitted via socket", { incident_id, status });
    } catch (e) {
      log.warn("[voice] status alert failed — incident card still works", {
        incident_id,
        status,
        err: e instanceof Error ? e.message : e,
      });
    }
  }

  function shouldIgnoreForPolicy(d: DetectionEvent): IngestDetectionResult | null {
    const isLegacy = d.safety === undefined;
    const treatAsDanger = isLegacy || d.safety === "danger";

    // Allow camera_healthy events regardless of safety field (they're not emergencies)
    const isCameraHealthy = d.event_type === "camera_healthy";

    if (!treatAsDanger && !isCameraHealthy) {
      log.info("Detection ignored (safety)", { camera_id: d.camera_id, safety: d.safety });
      return { ignored: true, reason: "safety_safe" };
    }

    if (d.confidence < dangerConfidenceMin() && !isCameraHealthy) {
      log.info("Detection ignored (confidence below threshold)", {
        camera_id: d.camera_id,
        confidence: d.confidence,
        min: dangerConfidenceMin(),
      });
      return { ignored: true, reason: "below_confidence_threshold" };
    }

    return null;
  }

  async function saveClip(incidentId: string, clipBase64: string): Promise<string> {
    await mkdir(clipsPublicDir, { recursive: true });
    const filename = `${incidentId}.mp4`;
    const buf = Buffer.from(clipBase64, "base64");
    await writeFile(join(clipsPublicDir, filename), buf);
    log.info("Danger clip saved", { incident_id: incidentId, bytes: buf.length });
    return `/clips/${filename}`;
  }

  /**
   * Normalizes policy, dedupes by camera + type within a window, then creates or updates.
   */
  async function ingestDetection(
    d: DetectionEvent,
    attempt = 0,
    clipBase64?: string
  ): Promise<IngestDetectionResult> {
    log.info("[detection received]", {
      camera_id: d.camera_id,
      event_type: d.event_type,
      safety: d.safety,
      confidence: d.confidence,
      severity_hint: d.severity_hint,
      reason: d.reason?.slice(0, 80) || "(none)",
    });

    const ignored = shouldIgnoreForPolicy(d);
    if (ignored) return ignored;

    const windowMs = dedupWindowMs();
    const windowStart = new Date(Date.now() - windowMs);

    const base = detectionToIncidentPayload(d);

    // Only search for deduplication within "danger" events (not monitoring)
    // Monitoring cards stay separate from incident cards
    const isMonitoringCard = base.status === "monitoring";
    const statusesToSearch = isMonitoringCard ? ["monitoring"] : ["awaiting_review"];

    const existing = await Incident.findOne({
      camera_id: base.camera_id,
      type: base.type,
      status: { $in: statusesToSearch },
      updatedAt: { $gte: windowStart },
    })
      .sort({ updatedAt: -1 })
      .exec();

    if (existing) {
      const prevConf = Number((existing as { confidence: unknown }).confidence);
      const newConfidence = Math.max(
        Number.isFinite(prevConf) ? prevConf : 0,
        d.confidence
      );
      const mergedForFields: DetectionEvent = { ...d, confidence: newConfidence };
      const floor = existing.severity as IncidentSeverity;
      const fields = resolveIncidentFields(mergedForFields, { severityFloor: floor });

      const prevSummary = String((existing as { summary?: unknown }).summary ?? "");
      const nextSummary = [prevSummary, d.summary].filter(Boolean).join(" | ").slice(0, 2000);
      const prevOcc = Number((existing as { occurrence_count?: unknown }).occurrence_count);
      const occurrence_count =
        (Number.isFinite(prevOcc) && prevOcc > 0 ? prevOcc : 1) + 1;

      const existingIncidentId = String(existing.incident_id);
      let mergedClipUrl: string | undefined;
      if (clipBase64 && !((existing as { clip_url?: string }).clip_url)) {
        try {
          mergedClipUrl = await saveClip(existingIncidentId, clipBase64);
        } catch (e) {
          log.warn("Failed to save merged clip", {
            incident_id: existingIncidentId,
            err: e instanceof Error ? e.message : e,
          });
        }
      }

      // Merge reason: keep best non-empty reason from either detection
      const prevReason = String((existing as { reason?: unknown }).reason ?? "");
      const nextReason = d.reason?.trim() || prevReason;

      const updateFields: Record<string, unknown> = {
        confidence: newConfidence,
        severity: fields.severity,
        summary: nextSummary || fields.summary,
        reason: nextReason,
        occurrence_count,
        timestamp: d.timestamp,
        event_type: fields.event_type,
        recommended_responders: fields.recommended_responders,
        recommended_destination: fields.recommended_destination,
        eta_minutes: fields.eta_minutes,
        backup_destination: fields.backup_destination,
        destination_reason: fields.destination_reason ?? "",
        location: fields.location,
        primary_responder: fields.primary_responder ?? "",
        secondary_responder: fields.secondary_responder ?? "",
        recommendation_reason: fields.recommendation_reason ?? "",
      };
      if (d.motion_score !== undefined) {
        updateFields.motion_score = d.motion_score;
      }
      if (mergedClipUrl) updateFields.clip_url = mergedClipUrl;

      const updated = await Incident.findOneAndUpdate(
        { incident_id: existing.incident_id },
        updateFields,
        { new: true }
      ).exec();

      if (!updated) {
        log.warn("Dedupe update lost race", { incident_id: existing.incident_id });
        if (attempt >= 3) {
          throw new Error("Could not merge incident after concurrent updates");
        }
        return ingestDetection(d, attempt + 1);
      }

      const card = toCard(updated);
      io.emit("incident:updated", card);
      await emitList();
      log.info("Incident merged from detection", {
        incident_id: card.incident_id,
        occurrence_count,
      });
      return card;
    }

    const incident_id = await nextIncidentId();

    let clip_url = "";
    if (clipBase64) {
      try {
        clip_url = await saveClip(incident_id, clipBase64);
      } catch (e) {
        log.warn("Failed to save danger clip", {
          incident_id,
          err: e instanceof Error ? e.message : e,
        });
      }
    }

    log.info("[detection→card] incident created", {
      incident_id,
      event_type: base.event_type,
      severity: base.severity,
      confidence: base.confidence,
      reason: base.reason?.slice(0, 80) || "(none)",
    });

    const doc = await Incident.create({
      incident_id,
      type: base.type,
      summary: base.summary,
      reason: base.reason ?? "",
      timestamp: base.timestamp,
      occurrence_count: 1,
      severity: base.severity,
      confidence: base.confidence,
      status: base.status ?? "awaiting_review",
      recommended_responders: base.recommended_responders,
      recommended_destination: base.recommended_destination,
      eta_minutes: base.eta_minutes,
      voice_alert_url: "",
      clip_url,
      source: base.source,
      camera_id: base.camera_id,
      location: base.location,
      backup_destination: base.backup_destination,
      destination_reason: base.destination_reason ?? "",
      event_type: base.event_type,
      motion_score: base.motion_score,
      primary_responder: base.primary_responder ?? "",
      secondary_responder: base.secondary_responder ?? "",
      recommendation_reason: base.recommendation_reason ?? "",
    });

    const card = toCard(doc);
    io.emit("incident:created", card);
    await emitList();
    log.info("Incident created", { incident_id });
    void tryAttachVoiceForIncident(doc);
    return card;
  }

  return {
    ingestDetection,

    async regenerateVoice(incident_id: string): Promise<IncidentCard | null> {
      if (!isElevenLabsConfigured()) {
        throw new Error("ElevenLabs not configured");
      }
      const doc = await Incident.findOne({ incident_id }).exec();
      if (!doc) return null;
      await tryAttachVoiceForIncident(doc);
      const fresh = await Incident.findOne({ incident_id }).exec();
      return fresh ? toCard(fresh) : null;
    },

    async list(): Promise<IncidentCard[]> {
      const list = await Incident.find().sort({ createdAt: -1 }).limit(200).exec();
      return list.map((d) => toCard(d));
    },

    async getByIncidentId(incident_id: string): Promise<IncidentCard | null> {
      const doc = await Incident.findOne({ incident_id }).exec();
      return doc ? toCard(doc) : null;
    },

    async updateStatus(
      incident_id: string,
      status: IncidentStatus
    ): Promise<IncidentCard | null> {
      log.info("[review] backend status update received", { incident_id, status });

      const doc = await Incident.findOneAndUpdate(
        { incident_id },
        { status },
        { new: true }
      ).exec();
      if (!doc) return null;
      const card = toCard(doc);
      io.emit("incident:updated", card);
      await emitList();

      log.info("[review] status updated + socket emitted", { incident_id, status });

      // Fire-and-forget: generate spoken status-change alert (non-blocking)
      void generateStatusVoiceAlert(incident_id, status);

      return card;
    },

    emitList,

    async setVoiceAlertForIncident(
      incident_id: string,
      voiceUrl: string
    ): Promise<IncidentCard | null> {
      try {
        const base = resolvedPublicBaseUrl();
        const fullUrl = voiceUrl.startsWith("http") ? voiceUrl : `${base}${voiceUrl}`;
        const doc = await Incident.findOneAndUpdate(
          { incident_id },
          { voice_alert_url: fullUrl },
          { new: true }
        ).exec();
        if (!doc) {
          log.warn("setVoiceAlert: incident not found", { incident_id });
          return null;
        }
        const card = toCard(doc);
        io.emit("incident:updated", card);
        await emitList();
        log.info("Voice alert URL set", { incident_id, url: fullUrl });
        return card;
      } catch (e) {
        log.warn("setVoiceAlert failed", {
          incident_id,
          err: e instanceof Error ? e.message : e,
        });
        return null;
      }
    },

    async clearSession(): Promise<void> {
      // Delete all incidents from MongoDB
      try {
        await Incident.deleteMany({});
        log.info("All incidents cleared from database");
      } catch (e) {
        log.warn("Failed to clear incidents from database", {
          err: e instanceof Error ? e.message : e,
        });
      }

      // Delete all clip files
      try {
        await rm(clipsPublicDir, { recursive: true, force: true });
        log.info("Clips directory cleared");
      } catch (e) {
        log.warn("Failed to clear clips directory", {
          err: e instanceof Error ? e.message : e,
        });
      }

      // Delete all voice files
      try {
        await rm(voicePublicDir, { recursive: true, force: true });
        log.info("Voice directory cleared");
      } catch (e) {
        log.warn("Failed to clear voice directory", {
          err: e instanceof Error ? e.message : e,
        });
      }

      // Emit empty incident list to all clients
      io.emit("incident:list", []);
      io.emit("session:cleared");
      log.info("Session cleared — empty incident list broadcast");
    },
  };
}

export type IncidentService = ReturnType<typeof createIncidentService>;

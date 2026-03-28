import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Server as IoServer } from "socket.io";
import { resolvedPublicBaseUrl, isElevenLabsConfigured } from "../config/env.js";
import { voicePublicDir } from "../config/paths.js";
import { detectionToIncidentPayload } from "../engine/incidentEngine.js";
import { synthesizeIncidentSpeech } from "../integrations/elevenlabs.js";
import { Incident } from "../models/Incident.js";
import type { DetectionEvent, IncidentCard, IncidentStatus } from "../types/index.js";
import { buildIncidentVoiceScript } from "../utils/voiceScript.js";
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

  return {
    async createFromDetection(d: DetectionEvent): Promise<IncidentCard> {
      const base = detectionToIncidentPayload(d);
      const incident_id = await nextIncidentId();

      const doc = await Incident.create({
        incident_id,
        type: base.type,
        summary: "",
        severity: base.severity,
        confidence: base.confidence,
        status: base.status ?? "awaiting_review",
        recommended_responders: base.recommended_responders,
        recommended_destination: base.recommended_destination,
        eta_minutes: base.eta_minutes,
        voice_alert_url: "",
        source: base.source,
        camera_id: base.camera_id,
        location: base.location,
        backup_destination: base.backup_destination,
        hospital_reason: base.hospital_reason,
        event_type: base.event_type,
      });

      const card = toCard(doc);
      io.emit("incident:created", card);
      await emitList();
      log.info("Incident created", { incident_id });
      void tryAttachVoiceForIncident(doc);
      return card;
    },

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
      const doc = await Incident.findOneAndUpdate(
        { incident_id },
        { status },
        { new: true }
      ).exec();
      if (!doc) return null;
      const card = toCard(doc);
      io.emit("incident:updated", card);
      await emitList();
      return card;
    },

    emitList,
  };
}

export type IncidentService = ReturnType<typeof createIncidentService>;

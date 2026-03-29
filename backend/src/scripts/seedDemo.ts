/**
 * Optional: insert several mock incidents for dashboard demos without CV.
 * Run: npm run seed (from backend/)
 */
import "dotenv/config";
import { connectDb, disconnectDb } from "../db/connect.js";
import { detectionToIncidentPayload } from "../engine/incidentEngine.js";
import { Incident } from "../models/Incident.js";
import { nextIncidentId } from "../utils/id.js";
import { log } from "../utils/logger.js";
import type { DetectionEvent } from "../types/index.js";

const samples: DetectionEvent[] = [
  {
    camera_id: "iphone_cam_1",
    timestamp: new Date().toISOString(),
    location: { lat: 39.7684, lng: -86.1581 },
    event_type: "possible_fall",
    confidence: 0.88,
    audio_distress: true,
    motionless_duration: 7,
    summary: "Seed: possible fall with motionless duration.",
  },
  {
    camera_id: "iphone_cam_2",
    timestamp: new Date().toISOString(),
    location: { lat: 39.77, lng: -86.15 },
    event_type: "possible_altercation",
    confidence: 0.74,
    audio_distress: false,
    motionless_duration: 5,
    summary: "Seed: possible altercation.",
  },
  {
    camera_id: "iphone_cam_1",
    timestamp: new Date().toISOString(),
    location: { lat: 39.765, lng: -86.162 },
    event_type: "distress_audio_only",
    confidence: 0.55,
    audio_distress: true,
    motionless_duration: 0,
    summary: "Seed: distress audio only.",
  },
];

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    log.error("Set MONGODB_URI in backend/.env");
    process.exit(1);
  }
  await connectDb(uri);

  for (const d of samples) {
    const base = detectionToIncidentPayload(d);
    const incident_id = await nextIncidentId();
    await Incident.create({
      incident_id,
      type: base.type,
      summary: base.summary,
      timestamp: base.timestamp,
      occurrence_count: 1,
      severity: base.severity,
      confidence: base.confidence,
      status: "awaiting_review",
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
    log.info("Seeded", { incident_id });
  }

  await disconnectDb();
}

run().catch((err) => {
  log.error("Seed failed", { err });
  process.exit(1);
});

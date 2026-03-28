import type { DetectionEvent, DetectionEventType } from "../types/index.js";

const EVENT_TYPES: DetectionEventType[] = [
  "possible_fall",
  "person_down",
  "medical_collapse",
  "possible_altercation",
  "distress_audio_only",
];

function isDetectionEventType(v: unknown): v is DetectionEventType {
  return typeof v === "string" && EVENT_TYPES.includes(v as DetectionEventType);
}

export function parseDetectionEvent(body: unknown): DetectionEvent {
  if (body === null || typeof body !== "object") {
    throw new Error("Body must be a JSON object");
  }
  const b = body as Record<string, unknown>;

  if (typeof b.camera_id !== "string" || b.camera_id.trim() === "") {
    throw new Error("camera_id is required");
  }
  if (typeof b.timestamp !== "string" || b.timestamp.trim() === "") {
    throw new Error("timestamp is required");
  }
  if (!isDetectionEventType(b.event_type)) {
    throw new Error(`event_type must be one of: ${EVENT_TYPES.join(", ")}`);
  }
  if (typeof b.confidence !== "number" || Number.isNaN(b.confidence)) {
    throw new Error("confidence must be a number");
  }
  if (typeof b.audio_distress !== "boolean") {
    throw new Error("audio_distress must be a boolean");
  }
  if (typeof b.motionless_duration !== "number" || b.motionless_duration < 0) {
    throw new Error("motionless_duration must be a non-negative number");
  }
  const loc = b.location;
  if (loc === null || typeof loc !== "object") {
    throw new Error("location must be an object with lat and lng");
  }
  const l = loc as Record<string, unknown>;
  if (typeof l.lat !== "number" || typeof l.lng !== "number") {
    throw new Error("location.lat and location.lng must be numbers");
  }

  return {
    camera_id: b.camera_id,
    timestamp: b.timestamp,
    location: { lat: l.lat, lng: l.lng },
    event_type: b.event_type,
    confidence: b.confidence,
    audio_distress: b.audio_distress,
    motionless_duration: b.motionless_duration,
  };
}

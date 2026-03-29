import type { DetectionEvent, DetectionEventType } from "../types/index.js";

const LEGACY_EVENT_TYPES: DetectionEventType[] = [
  "possible_fall",
  "person_down",
  "medical_collapse",
  "possible_altercation",
  "distress_audio_only",
];

function isLegacyEventType(v: unknown): v is DetectionEventType {
  return typeof v === "string" && LEGACY_EVENT_TYPES.includes(v as DetectionEventType);
}

const DEFAULT_LOC = { lat: 39.7684, lng: -86.1581 };

function parseLocation(b: Record<string, unknown>): { lat: number; lng: number } {
  const loc = b.location;
  if (loc === null || typeof loc !== "object") {
    return DEFAULT_LOC;
  }
  const l = loc as Record<string, unknown>;
  if (typeof l.lat !== "number" || typeof l.lng !== "number") {
    throw new Error("location.lat and location.lng must be numbers when location is provided");
  }
  return { lat: l.lat, lng: l.lng };
}

/**
 * Person 1 contract: camera_id, timestamp, safety, event_type, confidence, audio_distress, summary
 */
function parsePerson1Body(b: Record<string, unknown>): DetectionEvent {
  if (typeof b.camera_id !== "string" || b.camera_id.trim() === "") {
    throw new Error("camera_id is required");
  }
  if (typeof b.timestamp !== "string" || b.timestamp.trim() === "") {
    throw new Error("timestamp is required");
  }
  const safetyRaw = b.safety;
  if (typeof safetyRaw !== "string" || (safetyRaw !== "safe" && safetyRaw !== "danger")) {
    throw new Error('safety must be "safe" or "danger"');
  }
  const safety = safetyRaw as "safe" | "danger";

  if (typeof b.event_type !== "string" || b.event_type.trim() === "") {
    throw new Error("event_type is required");
  }
  if (typeof b.confidence !== "number" || Number.isNaN(b.confidence)) {
    throw new Error("confidence must be a number");
  }
  if (typeof b.audio_distress !== "boolean") {
    throw new Error("audio_distress must be a boolean");
  }

  let motionless = 0;
  if (b.motionless_duration !== undefined) {
    if (typeof b.motionless_duration !== "number" || b.motionless_duration < 0) {
      throw new Error("motionless_duration must be a non-negative number when provided");
    }
    motionless = b.motionless_duration;
  }

  const location =
    b.location === undefined ? DEFAULT_LOC : parseLocation(b);

  return {
    camera_id: b.camera_id.trim(),
    timestamp: b.timestamp.trim(),
    location,
    event_type: b.event_type.trim(),
    confidence: b.confidence,
    audio_distress: b.audio_distress,
    motionless_duration: motionless,
    safety,
    summary: typeof b.summary === "string" ? b.summary : "",
    reason: typeof b.reason === "string" ? b.reason : undefined,
    severity_hint: typeof b.severity_hint === "string" ? b.severity_hint : undefined,
    motion_score: typeof b.motion_score === "number" ? b.motion_score : undefined,
  };
}

function parseLegacyBody(b: Record<string, unknown>): DetectionEvent {
  if (typeof b.camera_id !== "string" || b.camera_id.trim() === "") {
    throw new Error("camera_id is required");
  }
  if (typeof b.timestamp !== "string" || b.timestamp.trim() === "") {
    throw new Error("timestamp is required");
  }
  if (!isLegacyEventType(b.event_type)) {
    throw new Error(`event_type must be one of: ${LEGACY_EVENT_TYPES.join(", ")}`);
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

/**
 * Accepts Person 1 JSON (has `safety`) or legacy CLAUDE.md detection payloads.
 */
export function parseDetectionEvent(body: unknown): DetectionEvent {
  if (body === null || typeof body !== "object") {
    throw new Error("Body must be a JSON object");
  }
  const b = body as Record<string, unknown>;
  if (Object.prototype.hasOwnProperty.call(b, "safety")) {
    return parsePerson1Body(b);
  }
  return parseLegacyBody(b);
}

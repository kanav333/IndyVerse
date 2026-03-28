import type {
  DetectionEvent,
  IncidentSeverity,
  ResponderTag,
} from "../types/index.js";

/**
 * Deterministic responder rules (CLAUDE.md §11, hackathon-simple).
 */
export function recommendResponders(
  d: DetectionEvent,
  severity: IncidentSeverity
): ResponderTag[] {
  const { event_type, confidence, motionless_duration, audio_distress } = d;

  if (confidence < 0.5) {
    return ["Monitor only"];
  }

  if (event_type === "possible_altercation") {
    if (confidence < 0.55) {
      return ["Monitor only"];
    }
    return ["Police", "EMS"];
  }

  if (
    audio_distress &&
    (event_type === "possible_fall" || event_type === "medical_collapse") &&
    confidence >= 0.7
  ) {
    return ["EMS", "Police"];
  }

  if (
    event_type === "possible_fall" ||
    event_type === "person_down" ||
    event_type === "medical_collapse"
  ) {
    if (severity === "low" && confidence < 0.65) {
      return ["Monitor only"];
    }
    return ["EMS"];
  }

  if (event_type === "distress_audio_only") {
    if (confidence >= 0.65) {
      return ["EMS"];
    }
    return ["Monitor only"];
  }

  return severity === "low" ? ["Monitor only"] : ["EMS"];
}

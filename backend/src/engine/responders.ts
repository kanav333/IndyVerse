import type {
  DetectionEvent,
  IncidentSeverity,
  ResponderTag,
} from "../types/index.js";

function isMedicalPersonDownLike(et: string): boolean {
  return (
    et === "possible_fall" ||
    et === "person_down" ||
    et === "medical_collapse" ||
    et === "collapse_with_bystander_distress" ||
    et === "person_down_with_bystander_attention"
  );
}

/**
 * Deterministic responder rules (CLAUDE.md §11, hackathon-simple).
 */
export function recommendResponders(
  d: DetectionEvent,
  severity: IncidentSeverity
): ResponderTag[] {
  const { event_type, confidence, motionless_duration, audio_distress } = d;
  const et = String(event_type);

  if (confidence < 0.5) {
    return ["Monitor only"];
  }

  if (et === "possible_fight" || et === "possible_altercation") {
    if (confidence < 0.55) {
      return ["Monitor only"];
    }
    if (severity === "critical" || (audio_distress && confidence >= 0.65)) {
      return ["Police", "EMS"];
    }
    return ["Police", "EMS"];
  }

  if (et === "verbal_distress_or_conflict") {
    if (confidence < 0.55) return ["Monitor only"];
    return severity === "medium" ? ["EMS", "Police"] : ["EMS"];
  }

  if (
    audio_distress &&
    isMedicalPersonDownLike(et) &&
    confidence >= 0.7
  ) {
    if (et === "collapse_with_bystander_distress" || severity === "critical") {
      return ["EMS", "Police"];
    }
    return ["EMS", "Police"];
  }

  if (isMedicalPersonDownLike(et)) {
    if (severity === "low" && confidence < 0.65) {
      return ["Monitor only"];
    }
    return ["EMS"];
  }

  if (et === "distress_audio_only") {
    if (confidence >= 0.65) {
      return ["EMS"];
    }
    return ["Monitor only"];
  }

  if (severity === "critical") {
    return ["EMS", "Police"];
  }

  return severity === "low" ? ["Monitor only"] : ["EMS"];
}

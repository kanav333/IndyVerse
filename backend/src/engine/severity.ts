import type { DetectionEvent, IncidentSeverity } from "../types/index.js";

const RANK: Record<IncidentSeverity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export function maxSeverity(a: IncidentSeverity, b: IncidentSeverity): IncidentSeverity {
  return RANK[a] >= RANK[b] ? a : b;
}

/**
 * Rule-based severity: Person 1 mappings + legacy CLAUDE.md §10 behavior.
 */
export function computeSeverity(d: DetectionEvent): IncidentSeverity {
  const { confidence, motionless_duration, audio_distress, event_type } = d;
  const et = String(event_type);

  // Camera health checks are always low severity (monitoring, not emergency)
  if (et === "camera_healthy") {
    return "low";
  }

  if (et === "collapse_with_bystander_distress") {
    return confidence >= 0.35 ? "critical" : "medium";
  }

  // ── Fight with distress audio (explicit handling) ──────────────────────────
  if (et === "fight_with_distress_audio") {
    // Physical altercation + audio distress + person down → critical
    if (audio_distress && motionless_duration >= 3 && confidence >= 0.85) return "critical";
    // Physical altercation + audio distress → high
    if (audio_distress && confidence >= 0.75) return "high";
    // Physical altercation only → medium to high
    if (confidence >= 0.8) return "high";
    if (confidence >= 0.6) return "medium";
    return "low";
  }

  if (et === "possible_fight" || et === "possible_altercation") {
    if (audio_distress && confidence >= 0.5) return "critical";
    if (confidence >= 0.8) return "high";
    if (confidence >= 0.55) return "medium";
    return "low";
  }

  if (et === "person_down_with_bystander_attention") {
    return confidence >= 0.5 ? "high" : "medium";
  }

  if (et === "verbal_distress_or_conflict") {
    return confidence >= 0.4 ? "medium" : "low";
  }

  if (
    et === "possible_fall" ||
    et === "person_down" ||
    et === "medical_collapse"
  ) {
    if (confidence >= 0.85 && (motionless_duration >= 5 || audio_distress)) {
      return "high";
    }
    if (
      confidence >= 0.7 &&
      (motionless_duration >= 3 || audio_distress || confidence >= 0.78)
    ) {
      return "medium";
    }
    return "low";
  }

  if (et === "distress_audio_only") {
    if (confidence >= 0.85 && audio_distress) return "medium";
    if (confidence >= 0.65 && audio_distress) return "medium";
    if (confidence >= 0.55) return "low";
    return "low";
  }

  if (confidence >= 0.85) return "high";
  if (confidence >= 0.65) return "medium";
  return "low";
}

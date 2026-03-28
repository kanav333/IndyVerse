import type { DetectionEvent, IncidentSeverity } from "../types/index.js";

/**
 * Rule-based severity (Person 2 spec + CLAUDE.md §10).
 * High: strong confidence + persistence and/or audio distress.
 */
export function computeSeverity(d: DetectionEvent): IncidentSeverity {
  const { confidence, motionless_duration, audio_distress } = d;

  if (
    confidence >= 0.85 &&
    (motionless_duration >= 5 || audio_distress)
  ) {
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

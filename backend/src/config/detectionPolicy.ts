/** Tunable detection → incident policy (env overrides for demos / tuning). */

export const DEFAULT_DEDUP_WINDOW_MS = 90_000;
export const DEFAULT_DANGER_CONFIDENCE_MIN = 0.45;

export function dedupWindowMs(): number {
  const v = Number(process.env.DETECTION_DEDUP_MS);
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_DEDUP_WINDOW_MS;
}

/** Minimum confidence for danger / legacy detections to create or merge an incident. */
export function dangerConfidenceMin(): number {
  const v = Number(process.env.DETECTION_MIN_CONFIDENCE);
  return Number.isFinite(v) && v > 0 && v <= 1 ? v : DEFAULT_DANGER_CONFIDENCE_MIN;
}

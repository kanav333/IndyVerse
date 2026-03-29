import type {
  DetectionEvent,
  IncidentCard,
  IncidentSeverity,
  IncidentType,
} from "../types/index.js";
import { recommendHospital } from "./hospital.js";
import { recommendResponderSet } from "./responders.js";
import { computeSeverity, maxSeverity } from "./severity.js";

function incidentTypeFromDetection(d: DetectionEvent): IncidentType {
  return d.event_type as IncidentType;
}

const VALID_SEVERITY_HINTS = new Set<IncidentSeverity>(["low", "medium", "high", "critical"]);

function resolveSeverity(d: DetectionEvent): IncidentSeverity {
  // Prefer ML-provided severity_hint when it is a valid value
  if (d.severity_hint && VALID_SEVERITY_HINTS.has(d.severity_hint as IncidentSeverity)) {
    const mlSev = d.severity_hint as IncidentSeverity;
    // Never downgrade: take the max of ML hint and rule-based severity
    return maxSeverity(mlSev, computeSeverity(d));
  }
  return computeSeverity(d);
}

/**
 * Pure transformation: DetectionEvent -> incident fields (no id / persistence).
 */
export function detectionToIncidentPayload(d: DetectionEvent): Omit<
  IncidentCard,
  "incident_id" | "status" | "voice_alert_url"
> & {
  status?: IncidentCard["status"];
} {
  const type = incidentTypeFromDetection(d);
  const severity = resolveSeverity(d);
  const responderRec = recommendResponderSet(d, severity);
  const {
    recommended_destination,
    backup_destination,
    eta_minutes,
    destination_reason,
  } = recommendHospital(d, severity, type);

  // Camera health checks stay in "monitoring" status (not awaiting_review)
  const status = d.event_type === "camera_healthy" ? "monitoring" : "awaiting_review";

  return {
    type,
    severity,
    confidence: d.confidence,
    status,
    recommended_responders: responderRec.recommended_responders,
    recommended_destination,
    eta_minutes,
    source: "rules",
    camera_id: d.camera_id,
    location: d.location,
    backup_destination,
    destination_reason,
    event_type: d.event_type as IncidentType,
    summary: d.summary ?? "",
    timestamp: d.timestamp,
    reason: d.reason ?? "",
    motion_score: d.motion_score,
    primary_responder: responderRec.primary_responder,
    secondary_responder: responderRec.secondary_responder,
    recommendation_reason: responderRec.recommendation_reason,
  };
}

/**
 * Recomputes responders/hospital when severity is raised (e.g. dedupe merge).
 */
export function resolveIncidentFields(
  d: DetectionEvent,
  options?: { severityFloor?: IncidentSeverity }
): Omit<IncidentCard, "incident_id" | "status" | "voice_alert_url"> & {
  status?: IncidentCard["status"];
} {
  const base = detectionToIncidentPayload(d);
  const severity = options?.severityFloor
    ? maxSeverity(base.severity, options.severityFloor)
    : base.severity;

  const type = base.type;
  const responderRec = recommendResponderSet(d, severity);
  const {
    recommended_destination,
    backup_destination,
    eta_minutes,
    destination_reason,
  } = recommendHospital(d, severity, type);

  return {
    ...base,
    severity,
    recommended_responders: responderRec.recommended_responders,
    recommended_destination,
    backup_destination,
    eta_minutes,
    destination_reason,
    primary_responder: responderRec.primary_responder,
    secondary_responder: responderRec.secondary_responder,
    recommendation_reason: responderRec.recommendation_reason,
  };
}

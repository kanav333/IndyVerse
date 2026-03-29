import type {
  DetectionEvent,
  IncidentCard,
  IncidentSeverity,
  IncidentType,
} from "../types/index.js";
import { recommendHospital } from "./hospital.js";
import { recommendResponders } from "./responders.js";
import { computeSeverity, maxSeverity } from "./severity.js";

function incidentTypeFromDetection(d: DetectionEvent): IncidentType {
  return d.event_type as IncidentType;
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
  const severity = computeSeverity(d);
  const recommended_responders = recommendResponders(d, severity);
  const {
    recommended_destination,
    backup_destination,
    eta_minutes,
    hospital_reason,
  } = recommendHospital(d, severity, type);

  return {
    type,
    severity,
    confidence: d.confidence,
    status: "awaiting_review",
    recommended_responders,
    recommended_destination,
    eta_minutes,
    source: "rules",
    camera_id: d.camera_id,
    location: d.location,
    backup_destination,
    hospital_reason,
    event_type: d.event_type as IncidentType,
    summary: d.summary ?? "",
    timestamp: d.timestamp,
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
  const recommended_responders = recommendResponders(d, severity);
  const {
    recommended_destination,
    backup_destination,
    eta_minutes,
    hospital_reason,
  } = recommendHospital(d, severity, type);

  return {
    ...base,
    severity,
    recommended_responders,
    recommended_destination,
    backup_destination,
    eta_minutes,
    hospital_reason,
  };
}

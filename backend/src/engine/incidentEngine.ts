import type { DetectionEvent, IncidentCard, IncidentType } from "../types/index.js";
import { recommendHospital } from "./hospital.js";
import { recommendResponders } from "./responders.js";
import { computeSeverity } from "./severity.js";

/** Map detection event_type to persisted incident type (same enum for MVP). */
function incidentTypeFromDetection(d: DetectionEvent): IncidentType {
  return d.event_type;
}

/**
 * Pure transformation: DetectionEvent -> incident fields (no id / persistence).
 */
export function detectionToIncidentPayload(d: DetectionEvent): Omit<
  IncidentCard,
  "incident_id" | "status" | "summary" | "voice_alert_url"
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
    event_type: d.event_type,
  };
}

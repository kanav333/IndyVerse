import type { IncidentCard, IncidentStatus } from "../types/index.js";

/** Short operator-style line for spoken alerts (keep under ~400 chars for demo). */
export function buildIncidentVoiceScript(card: IncidentCard): string {
  const responders = card.recommended_responders.join(" and ");
  const kind = card.type.replace(/_/g, " ");
  const cam = card.camera_id ? `near Camera ${card.camera_id}` : "at observed location";
  const dest = card.recommended_destination
    ? ` Suggested destination: ${card.recommended_destination}${card.eta_minutes ? `, approximately ${card.eta_minutes} minutes away` : ""}.`
    : "";
  return (
    `${card.severity} severity alert. ${kind} detected ${cam}. ` +
    `Recommended response: ${responders}.` +
    dest +
    ` Awaiting operator review.`
  );
}

/**
 * Short spoken feedback phrase for operator status actions.
 * Emitted via voice:status_alert socket event — not stored to disk.
 */
export function buildStatusVoiceScript(status: IncidentStatus, incidentId: string): string {
  switch (status) {
    case "confirmed":
      return `Incident ${incidentId} confirmed. Dispatching recommended response now.`;
    case "escalated":
      return `Escalating incident ${incidentId} to full multi-agency response.`;
    case "false_positive":
      return `Incident ${incidentId} marked as false positive. No further action required.`;
    case "closed":
      return `Incident ${incidentId} has been closed.`;
    default:
      return `Incident ${incidentId} status updated.`;
  }
}

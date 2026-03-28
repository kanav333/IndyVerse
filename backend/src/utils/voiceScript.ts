import type { IncidentCard } from "../types/index.js";

/** Short operator-style line for spoken alerts (keep under ~400 chars for demo). */
export function buildIncidentVoiceScript(card: IncidentCard): string {
  const responders = card.recommended_responders.join(", ");
  const kind = card.type.replace(/_/g, " ");
  return (
    `IndyVerse Response alert. ${card.incident_id}. ` +
    `${card.severity} severity ${kind}. ` +
    `Recommend ${responders}. ` +
    `Suggested destination: ${card.recommended_destination}, about ${card.eta_minutes} minutes. ` +
    `Awaiting operator review.`
  );
}

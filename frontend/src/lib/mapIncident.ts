import type {
  DashboardIncident,
  IncidentCard,
  IncidentSeverity,
  UiSeverity,
  UiStatus,
} from "../types/incident";

function toUiSeverity(s: IncidentSeverity): UiSeverity {
  if (s === "critical" || s === "high" || s === "medium" || s === "low") return s;
  return "medium";
}

export function backendStatusToUi(status: string): UiStatus {
  switch (status) {
    case "awaiting_review":
      return "active";
    case "confirmed":
      return "responding";
    case "false_positive":
      return "false-positive";
    case "escalated":
      return "escalated";
    case "closed":
      return "resolved";
    case "monitoring":
      return "monitoring";
    default:
      return "active";
  }
}

function humanizeType(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Backend stores confidence 0–1; UI shows 0–100. */
export function confidencePercent(c: number): number {
  const n = c > 1 ? c : c * 100;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function formatLocation(card: IncidentCard): { short: string; detail: string } {
  if (card.location && typeof card.location.lat === "number") {
    const { lat, lng } = card.location;
    const label = `Near ${card.camera_id ?? "camera"} (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    return { short: "GPS fix", detail: label };
  }
  return { short: "Indianapolis", detail: "Location not provided for this incident." };
}

function buildEvidence(card: IncidentCard): string[] {
  const out: string[] = [];
  if (card.event_type) out.push(humanizeType(String(card.event_type)));
  if (card.occurrence_count && card.occurrence_count > 1) {
    out.push(`${card.occurrence_count} merged signals`);
  }
  if (out.length === 0 && card.summary) {
    out.push("AI / rules assessment");
  }
  if (out.length === 0) out.push("Signal logged");
  return out.slice(0, 5);
}

function buildTimeline(card: IncidentCard): { time: Date; event: string }[] {
  const rows: { time: Date; event: string }[] = [];
  const created = card.created_at ? new Date(card.created_at) : null;
  const ts = card.timestamp ? new Date(card.timestamp) : null;
  const t0 = ts && !Number.isNaN(ts.getTime()) ? ts : created;
  if (t0 && !Number.isNaN(t0.getTime())) {
    rows.push({ time: t0, event: "Incident recorded" });
  }
  if (card.summary) {
    rows.push({
      time: new Date(),
      event: card.summary.slice(0, 200),
    });
  }
  if (rows.length === 0) {
    rows.push({ time: new Date(), event: "Awaiting operator review" });
  }
  return rows;
}

export function mapIncidentCard(card: IncidentCard): DashboardIncident {
  const { short: location, detail: locationDetail } = formatLocation(card);
  const ts = card.timestamp
    ? new Date(card.timestamp)
    : card.created_at
      ? new Date(card.created_at)
      : new Date();

  const responders = (card.recommended_responders ?? []).map((r) =>
    r === "EMS" ? "EMS" : r === "Police" ? "Police" : r === "Fire" ? "Fire" : r === "Monitor only" ? "Monitor only" : String(r)
  );

  return {
    id: card.incident_id,
    backendStatus: card.status,
    type: humanizeType(card.type),
    severity: toUiSeverity(card.severity),
    confidence: confidencePercent(card.confidence),
    timestamp: Number.isNaN(ts.getTime()) ? new Date() : ts,
    status: backendStatusToUi(card.status),
    location,
    locationDetail,
    summary:
      card.summary?.trim() ||
      `${humanizeType(card.type)} detected${card.camera_id ? ` (${card.camera_id})` : ""}.`,
    reason: card.reason?.trim() || "",
    evidence: buildEvidence(card),
    timeline: buildTimeline(card),
    recommendedResponders: responders.length ? responders : ["Monitor only"],
    recommendedDestination: card.recommended_destination || "TBD",
    backupDestination: card.backup_destination?.trim() || "",
    etaMinutes: typeof card.eta_minutes === "number" ? card.eta_minutes : 0,
    destinationReason:
      card.destination_reason?.trim() ||
      "Routing based on severity, proximity, and mocked hospital capacity.",
    voiceAlertUrl: card.voice_alert_url?.trim() ?? "",
    clipUrl: card.clip_url?.trim() || undefined,
    cameraId: card.camera_id,
    motionScore: typeof card.motion_score === "number" ? card.motion_score : undefined,
    primaryResponder: card.primary_responder?.trim() || "",
    secondaryResponder: card.secondary_responder?.trim() || "",
    recommendationReason: card.recommendation_reason?.trim() || "",
  };
}

export function mapIncidentList(cards: IncidentCard[]): DashboardIncident[] {
  return cards.map(mapIncidentCard);
}

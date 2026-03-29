import hospitalsData from "../data/hospitals.json" with { type: "json" };
import type { DetectionEvent, IncidentSeverity, IncidentType } from "../types/index.js";
import { distanceKm, mockEtaMinutes } from "../utils/geo.js";
import { log } from "../utils/logger.js";

export interface HospitalRecord {
  name: string;
  short_name: string;
  type: string;
  trauma_level: number | null;
  accepts_emergency: boolean;
  capabilities: string[];
  lat: number;
  lng: number;
}

const hospitals = hospitalsData as HospitalRecord[];

export interface HospitalPick {
  recommended_destination: string;
  backup_destination: string;
  eta_minutes: number;
  destination_reason: string;
}

// ── Event type classification helpers ───────────────────────────────────────

function isTraumaEvent(et: string): boolean {
  return (
    et === "medical_collapse" ||
    et === "possible_fall" ||
    et === "person_down" ||
    et === "person_collapsed" ||
    et === "person_unconscious" ||
    et === "collapse_with_bystander_distress" ||
    et === "person_down_with_bystander_attention" ||
    et === "person_down_motionless" ||
    et === "medical_emergency" ||
    et === "seizure_suspected"
  );
}

function isViolenceEvent(et: string): boolean {
  return (
    et === "possible_fight" ||
    et === "altercation" ||
    et === "possible_altercation" ||
    et === "aggressive_behavior" ||
    et === "fight_with_distress_audio" ||
    et === "weapon_visible"
  );
}

function isDistressEvent(et: string): boolean {
  return (
    et === "distress_signal" ||
    et === "distress_audio_only" ||
    et === "help_seeking_behavior" ||
    et === "crowd_disturbance" ||
    et === "verbal_distress_or_conflict"
  );
}

// ── Scoring ─────────────────────────────────────────────────────────────────

function scoreHospital(
  h: HospitalRecord,
  dist: number,
  severity: IncidentSeverity,
  et: string
): number {
  let score = -dist * 1.5; // distance penalty

  const highSeverity = severity === "high" || severity === "critical";
  const needsTrauma = highSeverity && (isTraumaEvent(et) || isViolenceEvent(et));

  // Trauma-capable ERs get a large bonus for serious events
  if (needsTrauma && h.trauma_level === 1 && h.accepts_emergency) {
    score += 12;
  }
  if (needsTrauma && h.trauma_level === 2 && h.accepts_emergency) {
    score += 7;
  }

  // Any high-severity event should go to an ER, not urgent care
  if (highSeverity && h.type === "trauma_er") {
    score += 6;
  }
  if (highSeverity && h.type === "general_er" && h.accepts_emergency) {
    score += 4;
  }
  if (highSeverity && h.type === "urgent_care") {
    score -= 10; // actively penalise urgent care for high severity
  }

  // Violence events: prefer trauma ER with surgical capability
  if (isViolenceEvent(et) && h.capabilities.includes("trauma")) {
    score += 8;
  }
  if (isViolenceEvent(et) && h.capabilities.includes("surgery")) {
    score += 4;
  }

  // Distress / welfare checks: closest ER is fine; urgent care acceptable for low severity
  if (isDistressEvent(et) && severity === "low" && h.type === "urgent_care") {
    score += 5;
  }
  if (isDistressEvent(et) && h.accepts_emergency) {
    score += 2;
  }

  // Low severity → prefer closest urgent care
  if (severity === "low" && h.type === "urgent_care") {
    score += 8;
  }

  // Medium severity → general ER is fine
  if (severity === "medium" && h.type === "general_er" && h.accepts_emergency) {
    score += 3;
  }

  // Penalise non-emergency facilities for any emergency
  if (!h.accepts_emergency && severity !== "low") {
    score -= 6;
  }

  return score;
}

// ── Reason builder ────────────────────────────────────────────────────────

function buildDestinationReason(
  primary: HospitalRecord,
  backup: HospitalRecord,
  severity: IncidentSeverity,
  et: string,
  etaMin: number
): string {
  const etaStr = `ETA ~${etaMin} min`;

  if (severity === "critical") {
    return `Critical event — Level ${primary.trauma_level ?? "?"} trauma ER (${primary.short_name}) dispatched. ${etaStr}. Backup: ${backup.short_name}.`;
  }

  if ((severity === "high") && isTraumaEvent(et)) {
    return `High-severity medical event — routing to trauma-capable ER (${primary.short_name}). ${etaStr}. Backup: ${backup.short_name}.`;
  }

  if (isViolenceEvent(et)) {
    return `Violence/injury risk — trauma ER (${primary.short_name}) selected for potential injury management. ${etaStr}. Backup: ${backup.short_name}.`;
  }

  if (isDistressEvent(et) && severity === "low") {
    return `Low-severity distress — suggesting ${primary.short_name} for welfare check. ${etaStr}. ER backup: ${backup.short_name}.`;
  }

  if (severity === "low" && primary.type === "urgent_care") {
    return `Lower-severity event — routing to urgent care (${primary.short_name}). ${etaStr}. ER backup: ${backup.short_name}.`;
  }

  return `Routing to ${primary.short_name} based on proximity and severity (${severity}). ${etaStr}. Backup: ${backup.short_name}.`;
}

// ── Main export ───────────────────────────────────────────────────────────

export function recommendHospital(
  d: DetectionEvent,
  severity: IncidentSeverity,
  incidentType: IncidentType
): HospitalPick {
  const { lat, lng } = d.location;
  const et = String(incidentType);

  log.info("[hospital] destination logic invoked", {
    camera_id: d.camera_id,
    event_type: et,
    severity,
    lat: lat.toFixed(4),
    lng: lng.toFixed(4),
  });

  const ranked = hospitals
    .map((h) => {
      const dist = distanceKm(lat, lng, h.lat, h.lng);
      return {
        h,
        dist,
        score: scoreHospital(h, dist, severity, et),
      };
    })
    .sort((a, b) => b.score - a.score);

  const primary = ranked[0];
  const backup = ranked[1] ?? primary;

  const eta = mockEtaMinutes(primary.dist, severity);
  const destination_reason = buildDestinationReason(
    primary.h, backup.h, severity, et, eta
  );

  log.info("[hospital] destination selected", {
    primary: primary.h.short_name,
    backup: backup.h.short_name,
    eta_minutes: eta,
    dist_km: primary.dist.toFixed(2),
    score: primary.score.toFixed(2),
  });

  return {
    recommended_destination: primary.h.name,
    backup_destination: backup.h.name,
    eta_minutes: eta,
    destination_reason,
  };
}

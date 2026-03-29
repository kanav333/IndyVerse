import hospitalsData from "../data/hospitals.json" with { type: "json" };
import type { DetectionEvent, IncidentSeverity, IncidentType } from "../types/index.js";
import { distanceKm, mockEtaMinutes } from "../utils/geo.js";

export interface HospitalRecord {
  name: string;
  type: string;
  trauma_level: number | null;
  accepts_emergency: boolean;
  lat: number;
  lng: number;
}

const hospitals = hospitalsData as HospitalRecord[];

export interface HospitalPick {
  recommended_destination: string;
  backup_destination: string;
  eta_minutes: number;
  hospital_reason: string;
}

function scoreHospital(
  h: HospitalRecord,
  dist: number,
  severity: IncidentSeverity,
  type: IncidentType
): number {
  let score = -dist;
  const wantsTrauma =
    (severity === "high" || severity === "critical") &&
    (type === "medical_collapse" ||
      type === "possible_fall" ||
      type === "person_down" ||
      type === "collapse_with_bystander_distress" ||
      type === "person_down_with_bystander_attention");

  if (wantsTrauma && h.trauma_level === 1 && h.accepts_emergency) {
    score += 8;
  }
  if ((severity === "high" || severity === "critical") && h.type === "trauma_er") {
    score += 5;
  }
  if (severity === "low" && h.type === "urgent_care") {
    score += 6;
  }
  if (severity !== "low" && h.accepts_emergency) {
    score += 2;
  }
  if (type === "possible_altercation" && h.type === "trauma_er") {
    score += 3;
  }
  return score;
}

export function recommendHospital(
  d: DetectionEvent,
  severity: IncidentSeverity,
  incidentType: IncidentType
): HospitalPick {
  const { lat, lng } = d.location;

  const ranked = hospitals
    .map((h) => {
      const dist = distanceKm(lat, lng, h.lat, h.lng);
      return {
        h,
        dist,
        score: scoreHospital(h, dist, severity, incidentType),
      };
    })
    .sort((a, b) => b.score - a.score);

  const primary = ranked[0];
  const backup = ranked[1] ?? primary;

  const eta = mockEtaMinutes(primary.dist, severity);

  let reason = `Closest fit by mock routing from incident coordinates; ${primary.h.name} scored best for severity ${severity} and type ${incidentType}.`;
  if ((severity === "high" || severity === "critical") && primary.h.trauma_level === 1) {
    reason = `${severity === "critical" ? "Critical" : "High"}-severity medical pattern — routing toward Level ${primary.h.trauma_level} trauma-capable ER (${primary.h.name}).`;
  }
  if (severity === "low" && primary.h.type === "urgent_care") {
    reason = `Lower severity — suggesting urgent care (${primary.h.name}) with ER backup ${backup.h.name}.`;
  }

  return {
    recommended_destination: primary.h.name,
    backup_destination: backup.h.name,
    eta_minutes: eta,
    hospital_reason: reason,
  };
}

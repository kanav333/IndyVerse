import type { Hospital, Incident } from "../../../shared/types/incident";
import { recommendHospital } from "./recommendHospital";

export type MapIncidentData = {
  incidentMarker: {
    lat: number;
    lng: number;
    label: string;
  };
  recommendedHospital: Hospital;
  backupHospital: Hospital | null;
  hospitalMarker: {
    lat: number;
    lng: number;
    label: string;
  };
  backupHospitalMarker: {
    lat: number;
    lng: number;
    label: string;
  } | null;
  route: Array<[number, number]>;
  backupRoute: Array<[number, number]> | null;
  eta_minutes: number;
  backup_eta_minutes: number | null;
  reason: string;
};

const formatIncidentLabel = (incident: Incident): string => {
  return `${incident.severity.toUpperCase()}: ${incident.type.replace(/_/g, " ")}`;
};

const formatHospitalLabel = (hospital: Hospital, prefix: string): string => {
  return `${prefix}: ${hospital.name}`;
};

export function buildMapIncidentData(
  incident: Incident,
  hospitals: Hospital[],
): MapIncidentData {
  const recommendation = recommendHospital(incident, hospitals);

  const incidentMarker = {
    lat: incident.location.lat,
    lng: incident.location.lng,
    label: formatIncidentLabel(incident),
  };

  const hospitalMarker = {
    lat: recommendation.recommended.lat,
    lng: recommendation.recommended.lng,
    label: formatHospitalLabel(recommendation.recommended, "Recommended"),
  };

  const backupHospitalMarker = recommendation.backup
    ? {
        lat: recommendation.backup.lat,
        lng: recommendation.backup.lng,
        label: formatHospitalLabel(recommendation.backup, "Backup"),
      }
    : null;

  const route: Array<[number, number]> = [
    [incident.location.lat, incident.location.lng],
    [recommendation.recommended.lat, recommendation.recommended.lng],
  ];

  const backupRoute: Array<[number, number]> | null = recommendation.backup
    ? [
        [incident.location.lat, incident.location.lng],
        [recommendation.backup.lat, recommendation.backup.lng],
      ]
    : null;

  return {
    incidentMarker,
    recommendedHospital: recommendation.recommended,
    backupHospital: recommendation.backup,
    hospitalMarker,
    backupHospitalMarker,
    route,
    backupRoute,
    eta_minutes: recommendation.eta_minutes,
    backup_eta_minutes: recommendation.backup_eta_minutes,
    reason: recommendation.reason,
  };
}

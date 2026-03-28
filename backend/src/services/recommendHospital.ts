import type { Hospital, Incident } from "../../../shared/types/incident";
import { calculateDistanceMiles, estimateEtaMinutes } from "./eta";

export type HospitalRecommendationResult = {
  recommended: Hospital;
  backup: Hospital | null;
  eta_minutes: number;
  backup_eta_minutes: number | null;
  reason: string;
};

type ScoredHospital = {
  hospital: Hospital;
  distanceMiles: number;
  etaMinutes: number;
};

const isTraumaCapable = (hospital: Hospital): boolean => {
  if (hospital.type !== "ER") {
    return false;
  }

  const traumaLevel = hospital.traumaLevel?.trim();

  if (!traumaLevel || traumaLevel === "N/A") {
    return false;
  }

  return /level\s*(i|ii|iii|iv|v)\b/i.test(traumaLevel);
};

const scoreHospitals = (incident: Incident, hospitals: Hospital[]): ScoredHospital[] => {
  return hospitals.map((hospital) => {
    const distanceMiles = calculateDistanceMiles(
      incident.location.lat,
      incident.location.lng,
      hospital.lat,
      hospital.lng,
    );

    return {
      hospital,
      distanceMiles,
      etaMinutes: estimateEtaMinutes(distanceMiles),
    };
  });
};

const sortByEta = (hospitals: ScoredHospital[]): ScoredHospital[] => {
  return [...hospitals].sort((left, right) => {
    if (left.etaMinutes !== right.etaMinutes) {
      return left.etaMinutes - right.etaMinutes;
    }

    if (left.distanceMiles !== right.distanceMiles) {
      return left.distanceMiles - right.distanceMiles;
    }

    return left.hospital.name.localeCompare(right.hospital.name);
  });
};

const buildReason = (incident: Incident, hospital: Hospital): string => {
  if (incident.severity === "high" && isTraumaCapable(hospital)) {
    return `High severity incident prioritized a trauma-capable ER: ${hospital.name}.`;
  }

  if (incident.severity === "medium" && hospital.type === "ER") {
    return `Medium severity incident prioritized the nearest ER: ${hospital.name}.`;
  }

  if (incident.severity === "low" && hospital.type === "Urgent Care") {
    return `Low severity incident allowed the nearest urgent care or ER, and ${hospital.name} was the best match.`;
  }

  return `Selected ${hospital.name} as the nearest appropriate destination for this incident.`;
};

export function recommendHospital(
  incident: Incident,
  hospitals: Hospital[],
): HospitalRecommendationResult {
  if (hospitals.length === 0) {
    throw new Error("No hospitals provided for recommendation.");
  }

  const scoredHospitals = scoreHospitals(incident, hospitals);

  let rankedHospitals: ScoredHospital[] = [];

  if (incident.severity === "high") {
    const traumaErs = scoredHospitals.filter(({ hospital }) => isTraumaCapable(hospital));
    const otherErs = scoredHospitals.filter(
      ({ hospital }) => hospital.type === "ER" && !isTraumaCapable(hospital),
    );
    const remainingHospitals = scoredHospitals.filter(
      ({ hospital }) => hospital.type !== "ER",
    );

    rankedHospitals =
      traumaErs.length > 0
        ? sortByEta(traumaErs)
            .concat(sortByEta(otherErs))
            .concat(sortByEta(remainingHospitals))
        : otherErs.length > 0
          ? sortByEta(otherErs).concat(sortByEta(remainingHospitals))
          : sortByEta(remainingHospitals);
  } else if (incident.severity === "medium") {
    const ers = scoredHospitals.filter(({ hospital }) => hospital.type === "ER");

    rankedHospitals =
      ers.length > 0
        ? sortByEta(ers).concat(sortByEta(scoredHospitals.filter(({ hospital }) => hospital.type !== "ER")))
        : sortByEta(scoredHospitals);
  } else {
    const urgentCareOrErs = scoredHospitals.filter(
      ({ hospital }) => hospital.type === "ER" || hospital.type === "Urgent Care",
    );

    rankedHospitals =
      urgentCareOrErs.length > 0
        ? sortByEta(urgentCareOrErs).concat(
            sortByEta(
              scoredHospitals.filter(
                ({ hospital }) => hospital.type !== "ER" && hospital.type !== "Urgent Care",
              ),
            ),
          )
        : sortByEta(scoredHospitals);
  }

  const recommendedChoice = rankedHospitals[0];
  const backupChoice = rankedHospitals[1] ?? null;

  return {
    recommended: recommendedChoice.hospital,
    backup: backupChoice?.hospital ?? null,
    eta_minutes: recommendedChoice.etaMinutes,
    backup_eta_minutes: backupChoice?.etaMinutes ?? null,
    reason: buildReason(incident, recommendedChoice.hospital),
  };
}

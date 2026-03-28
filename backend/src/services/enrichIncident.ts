import type { Hospital, Incident } from "../../../shared/types/incident";
import { generateIncidentSummary } from "../integrations/gemini/generateSummary";
import {
  generateVoiceAlert,
  type VoiceAlertResult,
} from "../integrations/elevenlabs/generateVoiceAlert";
import { buildMapIncidentData, type MapIncidentData } from "./mapData";

export type EnrichedIncidentResult = {
  incident: Incident;
  summary: string;
  mapData: MapIncidentData;
  voiceAlert: VoiceAlertResult;
};

const DEFAULT_SUMMARY = "Incident detected. Review the dashboard for details.";

const getSafeSummary = (incident: Incident, summary: string | null | undefined): string => {
  const normalizedSummary = summary?.trim();

  if (normalizedSummary) {
    return normalizedSummary;
  }

  if (incident.summary.trim()) {
    return incident.summary.trim();
  }

  return DEFAULT_SUMMARY;
};

const buildVoiceFallback = (): VoiceAlertResult => {
  return {
    success: false,
    provider: "fallback",
    message: "Voice alert generation unavailable. Fallback result returned.",
  };
};

export async function enrichIncident(
  incident: Incident,
  hospitals: Hospital[],
): Promise<EnrichedIncidentResult> {
  const mapData = buildMapIncidentData(incident, hospitals);

  let summary = getSafeSummary(incident, incident.summary);

  try {
    summary = getSafeSummary(incident, await generateIncidentSummary(incident));
  } catch {
    summary = getSafeSummary(incident, incident.summary);
  }

  let voiceAlert: VoiceAlertResult = buildVoiceFallback();

  try {
    voiceAlert = await generateVoiceAlert(summary);
  } catch {
    voiceAlert = buildVoiceFallback();
  }

  return {
    incident,
    summary,
    mapData,
    voiceAlert,
  };
}

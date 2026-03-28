import type { Incident } from "../../../../shared/types/incident";

type GeminiGenerateContentResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

const GEMINI_MODEL = "gemini-1.5-flash";
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const formatIncidentType = (incidentType: Incident["type"]): string => {
  return incidentType.replace(/_/g, " ");
};

const formatConfidence = (confidence: number): string => {
  return `${Math.round(confidence * 100)}%`;
};

const formatResponders = (responders: string[]): string => {
  return responders.length > 0 ? responders.join(", ") : "Monitor only";
};

const cleanSummary = (summary: string): string => {
  return summary.replace(/\s+/g, " ").trim();
};

export function buildIncidentSummaryPrompt(incident: Incident): string {
  const destination = incident.recommended_destination || "No destination assigned";
  const address = incident.location.address || "address unavailable";

  return [
    "Write a concise 1-2 sentence operator-facing emergency dashboard summary.",
    "Keep it factual, short, action-oriented, and not exaggerated.",
    "Mention the incident type, severity, confidence, responder recommendation, and destination.",
    "Do not invent facts or medical conclusions.",
    `Incident type: ${formatIncidentType(incident.type)}.`,
    `Severity: ${incident.severity}.`,
    `Confidence: ${formatConfidence(incident.confidence)}.`,
    `Status: ${incident.status}.`,
    `Summary context: ${incident.summary}.`,
    `Recommended responders: ${formatResponders(incident.recommended_responders)}.`,
    `Recommended destination: ${destination}.`,
    `ETA minutes: ${incident.eta_minutes}.`,
    `Location: ${address}.`,
    `Timestamp: ${incident.timestamp}.`,
  ].join(" ");
}

export function generateFallbackSummary(incident: Incident): string {
  const typeLabel = formatIncidentType(incident.type);
  const address = incident.location.address || "the reported location";
  const destination = incident.recommended_destination || "the nearest appropriate facility";
  const responders = formatResponders(incident.recommended_responders);
  const confidence = formatConfidence(incident.confidence);

  return cleanSummary(
    `${incident.severity.charAt(0).toUpperCase()}${incident.severity.slice(1)}-severity ${typeLabel} reported near ${address} with ${confidence} confidence. ` +
      `Recommended response: ${responders}. Suggested destination: ${destination} in about ${incident.eta_minutes} minutes.`,
  );
}

export async function generateIncidentSummary(incident: Incident): Promise<string> {
  const fallbackSummary = generateFallbackSummary(incident);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

  if (!apiKey) {
    return fallbackSummary;
  }

  try {
    const response = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: buildIncidentSummaryPrompt(incident),
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 120,
        },
      }),
    });

    if (!response.ok) {
      return fallbackSummary;
    }

    const data = (await response.json()) as GeminiGenerateContentResponse;
    const generatedText = cleanSummary(
      data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join(" ") || "",
    );

    return generatedText || fallbackSummary;
  } catch {
    return fallbackSummary;
  }
}

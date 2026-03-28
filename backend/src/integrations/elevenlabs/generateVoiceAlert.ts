export type VoiceAlertResult = {
  success: boolean;
  audio_url?: string;
  audio_base64?: string;
  provider: "elevenlabs" | "fallback";
  message: string;
};

const ELEVENLABS_API_URL = "https://api.elevenlabs.io/v1/text-to-speech";
const DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL";
const MAX_VOICE_TEXT_LENGTH = 220;

const cleanVoiceText = (text: string): string => {
  return text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[^\w\s.,:%-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

export function buildVoiceAlertText(summary: string): string {
  const cleanedSummary = cleanVoiceText(summary);

  if (!cleanedSummary) {
    return "Operator alert. Incident detected. Review the dashboard for details.";
  }

  const shortenedSummary =
    cleanedSummary.length > MAX_VOICE_TEXT_LENGTH
      ? `${cleanedSummary.slice(0, MAX_VOICE_TEXT_LENGTH).trim()}...`
      : cleanedSummary;

  return `Operator alert. ${shortenedSummary}`;
}

const buildFallbackResult = (message: string): VoiceAlertResult => {
  return {
    success: false,
    provider: "fallback",
    message,
  };
};

export async function generateVoiceAlert(summary: string): Promise<VoiceAlertResult> {
  const voiceText = buildVoiceAlertText(summary);
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;

  if (!apiKey) {
    return buildFallbackResult("ElevenLabs API key not configured. Voice alert fallback returned.");
  }

  try {
    const response = await fetch(`${ELEVENLABS_API_URL}/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": apiKey,
      },
      body: JSON.stringify({
        text: voiceText,
        model_id: "eleven_turbo_v2_5",
        voice_settings: {
          stability: 0.4,
          similarity_boost: 0.75,
        },
      }),
    });

    if (!response.ok) {
      return buildFallbackResult("ElevenLabs request failed. Voice alert fallback returned.");
    }

    const audioBuffer = await response.arrayBuffer();

    if (audioBuffer.byteLength === 0) {
      return buildFallbackResult("ElevenLabs returned empty audio. Voice alert fallback returned.");
    }

    const audio_base64 = Buffer.from(audioBuffer).toString("base64");

    if (!audio_base64) {
      return buildFallbackResult("ElevenLabs audio response was malformed. Voice alert fallback returned.");
    }

    return {
      success: true,
      audio_base64,
      provider: "elevenlabs",
      message: "Voice alert generated successfully.",
    };
  } catch {
    return buildFallbackResult("ElevenLabs unavailable. Voice alert fallback returned.");
  }
}

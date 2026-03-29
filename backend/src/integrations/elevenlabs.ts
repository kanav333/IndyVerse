import { env, isElevenLabsConfigured } from "../config/env.js";
import { log } from "../utils/logger.js";

export { isElevenLabsConfigured };

/**
 * Text-to-speech via ElevenLabs REST API (sponsor integration).
 * Returns MP3 bytes. Caller writes to disk / CDN.
 */
export async function synthesizeIncidentSpeech(text: string): Promise<Buffer> {
  if (!isElevenLabsConfigured()) {
    throw new Error("ElevenLabs not configured");
  }

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${env.elevenLabsVoiceId}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": env.elevenLabsApiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: env.elevenLabsModelId,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    log.warn("ElevenLabs request failed", { status: res.status, body });
    throw new Error(`ElevenLabs HTTP ${res.status}`);
  }

  return Buffer.from(await res.arrayBuffer());
}

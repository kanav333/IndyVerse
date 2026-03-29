import "dotenv/config";

export const env = {
  port: Number(process.env.PORT ?? "3001"),
  mongodbUri: process.env.MONGODB_URI ?? "",
  corsOrigin: process.env.CORS_ORIGIN ?? "*",
  /** Base URL for links returned in API (voice MP3s). Default: http://localhost:{PORT} */
  publicBaseUrl: (process.env.PUBLIC_BASE_URL ?? "").replace(/\/$/, ""),
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY ?? "",
  /** Voice ID from ElevenLabs voice library */
  elevenLabsVoiceId: process.env.ELEVENLABS_VOICE_ID ?? "",
  elevenLabsModelId: process.env.ELEVENLABS_MODEL_ID ?? "eleven_multilingual_v2",
};

export function resolvedPublicBaseUrl(): string {
  return env.publicBaseUrl || `http://localhost:${env.port}`;
}

export function isElevenLabsConfigured(): boolean {
  return Boolean(env.elevenLabsApiKey && env.elevenLabsVoiceId);
}

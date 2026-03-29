import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Backend package root (works from `src/` in dev and `dist/` after build). */
const backendRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const voicePublicDir = join(backendRoot, "public", "voice");
export const clipsPublicDir = join(backendRoot, "public", "clips");
export const publicDir = join(backendRoot, "public");

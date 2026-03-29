import { log } from "../utils/logger.js";

/** Host part of URI (after user:pass@), e.g. cluster0.xxxxx.mongodb.net */
function mongoUriHost(uri: string): string | null {
  const s = uri.trim();
  const prefix = /^mongodb(\+srv)?:\/\//i.exec(s);
  if (!prefix) return null;
  const rest = s.slice(prefix[0].length);
  const at = rest.indexOf("@");
  if (at === -1) return null;
  const afterAt = rest.slice(at + 1);
  const host = afterAt.split("/")[0].split("?")[0].split(":")[0];
  return host || null;
}

/**
 * Reject the old template host only. Real Atlas hosts look like cluster0.xxxxx.mongodb.net.
 */
export function assertMongoUriLooksValid(uri: string): void {
  const host = mongoUriHost(uri);
  if (host === "cluster.mongodb.net") {
    log.error(
      "MONGODB_URI host is still the template 'cluster.mongodb.net'. In backend/.env set the host from Atlas → Connect → Drivers (looks like cluster0.xxxxx.mongodb.net). If your DB password contains @, encode it as %40."
    );
    process.exit(1);
  }
}

import { getApiBase } from "../services/api";

export function resolveMediaUrl(url: string): string {
  const u = url.trim();
  if (!u) return "";
  if (u.startsWith("http://") || u.startsWith("https://")) return u;
  const base = getApiBase().replace(/\/$/, "") || (typeof window !== "undefined" ? window.location.origin : "");
  const path = u.startsWith("/") ? u : `/${u}`;
  return `${base}${path}`;
}

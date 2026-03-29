import type { IncidentCard, IncidentStatus } from "../types/incident";

export function getApiBase(): string {
  const v = import.meta.env.VITE_API_BASE_URL;
  if (v === "") return "";
  return (v ?? "").trim() || "http://localhost:3001";
}

async function parseJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function fetchIncidents(): Promise<IncidentCard[]> {
  const base = getApiBase();
  const res = await fetch(`${base}/api/incidents`);
  if (!res.ok) {
    throw new Error(`Failed to load incidents (${res.status})`);
  }
  const data = await parseJson(res);
  if (!Array.isArray(data)) {
    throw new Error("Invalid incidents response");
  }
  return data as IncidentCard[];
}

export async function patchIncidentStatus(
  incidentId: string,
  status: IncidentStatus
): Promise<IncidentCard> {
  const base = getApiBase();
  const res = await fetch(`${base}/api/incidents/${encodeURIComponent(incidentId)}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  const data = await parseJson(res);
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Update failed (${res.status})`;
    throw new Error(msg);
  }
  return data as IncidentCard;
}

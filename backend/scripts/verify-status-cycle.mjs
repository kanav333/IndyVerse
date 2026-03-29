#!/usr/bin/env node
/**
 * PATCH one incident through all four valid statuses (confidence check for Hour 8).
 * Uses first incident from GET /api/incidents, or INCIDENT_ID=INC-101 from env.
 * If list is empty, creates one via POST /api/demo/detections.
 *
 * Usage: BASE_URL=http://localhost:3001 node scripts/verify-status-cycle.mjs
 */
const base = (process.env.BASE_URL || "http://localhost:3001").replace(/\/$/, "");

async function j(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON (${res.status}): ${text.slice(0, 200)}`);
  }
}

async function main() {
  console.log("Base:", base);

  let id = process.env.INCIDENT_ID;
  if (!id) {
    const list = await j(await fetch(`${base}/api/incidents`));
    if (Array.isArray(list) && list[0]?.incident_id) {
      id = list[0].incident_id;
    }
  }
  if (!id) {
    const created = await j(
      await fetch(`${base}/api/demo/detections`, { method: "POST" })
    );
    id = created.incident_id;
    console.log("Created demo incident:", id);
  } else {
    console.log("Using incident:", id);
  }

  const statuses = ["awaiting_review", "confirmed", "false_positive", "closed"];

  for (const status of statuses) {
    const res = await fetch(`${base}/api/incidents/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`PATCH ${status} failed ${res.status}: ${err}`);
    }
    const data = await j(res);
    console.log(`PATCH → ${status}:`, "OK", { status: data.status });
  }

  console.log("\nverify:statuses OK — cycled all four statuses on", id);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

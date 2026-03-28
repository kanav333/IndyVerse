#!/usr/bin/env node
/**
 * POST one detection per event_type (Hours 5–6 sanity check).
 * Creates up to 5 new incidents in MongoDB — use a dev DB or delete rows in Atlas if needed.
 *
 * Usage: BASE_URL=http://localhost:3001 node scripts/verify-event-types.mjs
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

const types = [
  "possible_fall",
  "person_down",
  "medical_collapse",
  "possible_altercation",
  "distress_audio_only",
];

function bodyFor(event_type) {
  const ts = new Date().toISOString();
  const baseFields = {
    camera_id: `iphone_${event_type}`,
    timestamp: ts,
    location: { lat: 39.7684, lng: -86.1581 },
    event_type,
  };

  if (event_type === "distress_audio_only") {
    return {
      ...baseFields,
      confidence: 0.62,
      audio_distress: true,
      motionless_duration: 0,
    };
  }
  if (event_type === "possible_altercation") {
    return {
      ...baseFields,
      confidence: 0.74,
      audio_distress: false,
      motionless_duration: 5,
    };
  }
  return {
    ...baseFields,
    confidence: 0.82,
    audio_distress: true,
    motionless_duration: 6,
  };
}

async function main() {
  console.log("Base:", base);
  console.log("event_type | severity | responders | destination | eta_min");
  console.log("-".repeat(75));

  for (const event_type of types) {
    const res = await fetch(`${base}/api/detections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyFor(event_type)),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`${event_type}: ${res.status} ${t}`);
    }
    const d = await j(res);
    const responders = Array.isArray(d.recommended_responders)
      ? d.recommended_responders.join("+")
      : "";
    const dest = String(d.recommended_destination);
    console.log(
      `${event_type} | ${d.severity} | ${responders} | ${dest} | ${d.eta_minutes}`
    );
  }

  console.log("\nverify:engine OK — created 5 incidents (see Atlas or GET /api/incidents).");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Smoke-test REST endpoints. Requires: server running + valid MONGODB_URI on server.
 * Usage: BASE_URL=http://localhost:3001 node scripts/verify-api.mjs
 *
 * Person 1 detection (manual):
 *   curl -s -X POST "$BASE_URL/api/detections" -H 'Content-Type: application/json' \
 *     -d '{"camera_id":"iphone_cam_1","timestamp":"2026-03-28T23:10:00Z","safety":"danger","event_type":"collapse_with_bystander_distress","confidence":0.91,"audio_distress":true,"summary":"Test."}'
 *
 * Dedup + policy: npm run verify:detection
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

function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  console.log("Base:", base);

  const health = await j(await fetch(`${base}/health`));
  console.log("GET /health", health);
  expect(health.ok === true, "health.ok expected true");

  // Malformed JSON → 400, server stays up
  const badJson = await fetch(`${base}/api/detections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  console.log("POST /api/detections (bad JSON) → HTTP", badJson.status);
  expect(badJson.status === 400, "bad JSON expected 400");
  const badJsonBody = await badJson.json();
  expect(typeof badJsonBody.error === "string", "bad JSON should return { error }");

  // Valid JSON, invalid detection → 400
  const badDet = await fetch(`${base}/api/detections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ camera_id: "" }),
  });
  console.log("POST /api/detections (invalid detection) → HTTP", badDet.status);
  expect(badDet.status === 400, "invalid detection expected 400");

  const created = await j(
    await fetch(`${base}/api/demo/detections`, { method: "POST" })
  );
  console.log("POST /api/demo/detections →", created.incident_id);
  expect(created.incident_id && created.status, "demo should return incident");

  const list = await j(await fetch(`${base}/api/incidents`));
  console.log("GET /api/incidents → count", Array.isArray(list) ? list.length : "?");
  expect(Array.isArray(list), "list should be array");

  const id = created.incident_id;
  const one = await j(await fetch(`${base}/api/incidents/${id}`));
  console.log("GET /api/incidents/:id →", one.incident_id, one.status);

  const nf = await fetch(`${base}/api/incidents/INC-999999`);
  console.log("GET fake id → HTTP", nf.status);
  expect(nf.status === 404, "fake id expected 404");

  const badPatch = await fetch(`${base}/api/incidents/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "not_a_status" }),
  });
  console.log("PATCH invalid status → HTTP", badPatch.status);
  expect(badPatch.status === 400, "invalid status expected 400");

  const patched = await j(
    await fetch(`${base}/api/incidents/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "confirmed" }),
    })
  );
  console.log("PATCH status →", patched.status);
  expect(patched.status === "confirmed", "PATCH should persist");

  console.log("\nverify:api OK");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

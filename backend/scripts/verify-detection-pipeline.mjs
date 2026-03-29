#!/usr/bin/env node
/**
 * End-to-end: POST Person 1 detection → GET incidents → optional dedupe POST.
 *
 * Requires: server running + MONGODB_URI
 * Usage: BASE_URL=http://localhost:3001 node scripts/verify-detection-pipeline.mjs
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

const person1Sample = {
  camera_id: "iphone_cam_pipeline_test",
  timestamp: new Date().toISOString(),
  safety: "danger",
  event_type: "collapse_with_bystander_distress",
  confidence: 0.91,
  audio_distress: true,
  summary: "Pipeline verify: possible collapse with distress.",
};

async function main() {
  console.log("Base:", base);

  const post1 = await fetch(`${base}/api/detections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(person1Sample),
  });
  const body1 = await j(post1);
  console.log("POST /api/detections (Person 1) → HTTP", post1.status);
  expect(post1.status === 201, "expected 201 for danger + confidence");
  expect(body1.incident_id && body1.type === person1Sample.event_type, "incident shape");
  expect(body1.severity === "critical", "collapse_with_bystander_distress → critical");

  const postDup = await fetch(`${base}/api/detections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...person1Sample, confidence: 0.95, summary: "Second ping." }),
  });
  const bodyDup = await j(postDup);
  console.log("POST duplicate (dedupe) → HTTP", postDup.status);
  expect(postDup.status === 201, "dedupe returns 201 with updated card");
  expect(bodyDup.incident_id === body1.incident_id, "same incident_id when deduped");
  expect((bodyDup.occurrence_count ?? 0) >= 2, "occurrence_count increased");

  const list = await j(await fetch(`${base}/api/incidents`));
  expect(Array.isArray(list), "GET /api/incidents is array");
  const found = list.find((x) => x.incident_id === body1.incident_id);
  expect(found, "incident visible in list");

  const safeIgnored = await fetch(`${base}/api/detections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...person1Sample,
      safety: "safe",
      summary: "Should be ignored.",
    }),
  });
  const ign = await j(safeIgnored);
  console.log("POST safety=safe → HTTP", safeIgnored.status);
  expect(safeIgnored.status === 200 && ign.ignored === true, "safe → ignored");

  console.log("\nverify:detection-pipeline OK");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

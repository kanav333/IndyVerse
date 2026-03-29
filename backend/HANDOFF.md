# IndyVerse Response — backend handoff (Person 2)

Single reference for **Person 1, 3, 4**: base URL, payloads, routes, sockets, env. **Not** a replacement for `README.md` / `CLAUDE.md`.

**Default local base:** `http://localhost:3001`  
**Socket.IO:** same host/port, path `/socket.io/` (default client config).

**LAN / iPhone demo URL:** fill in **`TEAM_DEMO_URLS.md`** and share with the team (localhost vs laptop IP).

---

## Detection Event (POST body) — stable contract

`POST /api/detections`  
`Content-Type: application/json`

```json
{
  "camera_id": "iphone_cam_1",
  "timestamp": "2026-03-27T18:22:10",
  "location": { "lat": 39.7684, "lng": -86.1581 },
  "event_type": "possible_fall",
  "confidence": 0.88,
  "audio_distress": true,
  "motionless_duration": 7
}
```

**`event_type`:** `possible_fall` | `person_down` | `medical_collapse` | `possible_altercation` | `distress_audio_only`

Invalid shape → **400** `{ "error": "..." }`. Malformed JSON → **400** `{ "error": "Invalid JSON body" }`.

---

## Incident card (API JSON) — core + extras

Core team fields (always present on success):

| Field | Notes |
|--------|--------|
| `incident_id` | e.g. `INC-101` |
| `type` | Same enum family as detection `event_type` |
| `summary` | Empty until Gemini (Person 4) fills via future flow |
| `severity` | `low` \| `medium` \| `high` |
| `confidence` | number |
| `status` | see below |
| `recommended_responders` | e.g. `["EMS"]`, `["EMS","Police"]`, `["Monitor only"]` |
| `recommended_destination` | string (mock hospital routing) |
| `eta_minutes` | number (mock) |
| `voice_alert_url` | URL string or `""`; set when ElevenLabs configured |
| `source` | `"rules"` unless overridden later |

**`status`:** `awaiting_review` | `confirmed` | `false_positive` | `closed`

**Extra fields** (for map / debugging; safe for dashboard to read):

- `camera_id`, `location`, `backup_destination`, `hospital_reason`, `event_type`
- `created_at`, `updated_at` (ISO strings from Mongoose)

---

## HTTP routes

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` | Liveness; `db`, optional `elevenlabs` |
| POST | `/api/detections` | Ingest detection → create incident |
| GET | `/api/incidents` | List incidents (newest first) |
| GET | `/api/incidents/:id` | `:id` = `incident_id` (e.g. `INC-101`) |
| PATCH | `/api/incidents/:id/status` | Body: `{ "status": "<valid>" }` |
| GET | `/api/demo/sample-detection` | Raw sample JSON (no DB write) |
| POST | `/api/demo/detections` | Run sample through same pipeline as `/api/detections` |
| POST | `/api/incidents/:id/voice` | Regenerate ElevenLabs MP3 (503 if not configured) |
| GET | `/voice/:file.mp3` | Static audio when generated |

---

## Socket.IO events (server → client)

| Event | When | Payload |
|--------|------|---------|
| `incident:created` | New incident saved | One incident object |
| `incident:updated` | Status change or voice URL set | One incident object |
| `incident:list` | On client connect; after create/update | Array of incidents |

---

## Env vars (`backend/.env`)

| Variable | Required | Purpose |
|----------|----------|---------|
| `MONGODB_URI` | yes | Atlas connection string |
| `PORT` | no | Default `3001` |
| `CORS_ORIGIN` | no | `*` or comma-separated origins |
| `PUBLIC_BASE_URL` | no | Base for `voice_alert_url` (phone on LAN: use laptop IP) |
| `ELEVENLABS_API_KEY` | no | TTS |
| `ELEVENLABS_VOICE_ID` | no | TTS |
| `ELEVENLABS_MODEL_ID` | no | Default `eleven_multilingual_v2` |

---

## Verification (with server running)

```bash
cd backend && npm run verify:api
cd backend && npm run verify:socket
```

---

## TODOs by person

| Person | Integration |
|--------|-------------|
| **1** | POST structured detections to `/api/detections` (same JSON as above). |
| **3** | REST + Socket.IO client; subscribe to `incident:*`; PATCH status from UI; play `voice_alert_url` if non-empty. |
| **4** | Gemini: fill `summary` (needs agreed endpoint or manual patch). ElevenLabs: optional; backend already generates MP3 when keys set. Consolidate hospital seed with team if desired. |

---

## Source files (Person 2)

- Types: `src/types/index.ts`
- Engine: `src/engine/*`
- Routes: `src/routes/*`, `src/index.ts`
- Persistence: `src/models/Incident.ts`, `src/db/connect.ts`
- Sockets: `src/sockets/registerIncidentSockets.ts`, `src/services/incidentService.ts`

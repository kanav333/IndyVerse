# Person 2 — hour checklist (solo)

**Contracts:** root `CLAUDE.md` §15 (Detection Event) + incident fields in `src/types/index.ts`.

**Code in repo:** Routes, engine, Mongoose, sockets, validation, demo/seed, optional ElevenLabs, `verify:api` / `verify:socket`. See **`HANDOFF.md`** for teammate-facing API notes.

**Quick confidence checks (with server running):**

| Goal | Command / doc |
|------|-----------------|
| H1.3 demo URL for team | Edit **`TEAM_DEMO_URLS.md`** (localhost + LAN IP table). |
| All four PATCH statuses | `npm run verify:statuses` |
| All five `event_type` engine runs | `npm run verify:engine` (creates 5 incidents) |
| Atlas document shape | Browser: Atlas → Browse Collections → **`incidents`** |

---

## How to use this file

1. When you finish a task, add a row to **Verification log** (fill **Verified by** with your name or initials, **Date** when you did it).
2. Work through **Remaining tasks** top to bottom; remove or strike items as you complete them (or move them to the log only).

---

## Verification log

| ID | Task | Status | Verified by | Date |
|----|------|--------|-------------|------|
| H1.1 | Detection Event: CLAUDE §15 ↔ `parseDetectionEvent` / `DetectionEvent` | **Complete (repo)** — optional: skim §15 and add your initials | | |
| H1.2 | `IncidentCard`, `IncidentStatus`, `ResponderTag`, `DetectionEvent` in `src/types/index.ts` | **Complete (repo)** — matches team incident + status enums | | 2026-03-28 |
| H1.4 | HTTP routes mounted in `src/index.ts` + `routes/*` | **Complete (repo)** — see note below | | 2026-03-28 |
| H1.5 | Socket.IO event names | **Complete (repo)** — `incident:created`, `incident:updated`, `incident:list` in `incidentService.ts` | | 2026-03-28 |

**H1.2 note:** `IncidentCard` includes `incident_id`, `type`, `summary`, `severity`, `confidence`, `status`, `recommended_responders`, `recommended_destination`, `eta_minutes`, `voice_alert_url`, `source`, plus optional `camera_id`, `location`, etc. Statuses: `awaiting_review` \| `confirmed` \| `false_positive` \| `closed`.

**H1.4 note:** `GET /health`; `POST /api/detections`; `GET\|PATCH /api/incidents…` (+ `POST /api/incidents/:id/voice`); `GET /api/demo/sample-detection`, `POST /api/demo/detections`; static `GET /voice/*.mp3`.

---

### Next up (you on your machine)

1. **H1.3** — Fill **`TEAM_DEMO_URLS.md`** with the base URL your team will use (add your LAN IP row for iPhone demos).
2. ~~**H1.6**~~ — Done once Mongo connects. Optional: **`npm run verify:statuses`**, **`npm run verify:engine`**, Atlas peek.

---

## Remaining tasks (in order)

### Hour 1 (you only)

1. **H1.3** — Demo **base URL** written down for Person 1 / 3.
2. **H1.6** — **`MONGODB_URI`** in `.env`.

### Hour 2

3. **`npm install`** in `backend/` (if not already).
4. **`npm run dev`** — no crash.
5. **`curl -s http://localhost:3001/health`** → `ok: true`, `db: connected`.
6. **`npm run build`**.

### Hour 3

7. In **Atlas / Compass**, open **`incidents`** after first incident create.
8. Confirm documents include what the dashboard needs: `incident_id`, `severity`, `status`, `location`, etc.

### Hour 4

9. **`POST /api/detections`** with `src/data/sample-detection.json` **or** **`POST /api/demo/detections`**.
10. Confirm invalid bodies → **400**, server stays up (also covered by **`npm run verify:api`**).
11. **`GET /api/incidents`** shows new rows.

### Hours 5–6

12. One test **per `event_type`**: `possible_fall`, `person_down`, `medical_collapse`, `possible_altercation`, `distress_audio_only` — note severity, responders, hospital, ETA; tweak `src/engine/*` only if the demo story is wrong.

### Hour 7

13. **`GET /api/incidents/<incident_id>`** returns one object.
14. Fake **`incident_id`** → **404**.

### Hour 8

15. **`PATCH`** each status on a real id: `awaiting_review`, `confirmed`, `false_positive`, `closed` (verify-api only exercises one path; you should hit all four).
16. **`npm run verify:socket`** with server running.

### Hour 9

17. **`npm run seed`** **or** several demo POSTs.
18. **Restart** server — data persists; **`GET /api/incidents`** OK.
19. Set **`CORS_ORIGIN`** if the dashboard origin is not covered by `*`.

### Hour 10

20. Send teammates **`HANDOFF.md`**.
21. Share **base URL** + **Socket.IO** (`/socket.io/` on same host/port).
22. Point to **`npm run verify:api`** and **`npm run verify:socket`**.
23. Note **`voice_alert_url`** / ElevenLabs env behavior.

### One-shot (after Hour 2)

24. **`npm run verify:api`**
25. **`npm run verify:socket`**

---

## Reference — original hour bullets (optional)

<details>
<summary>Click to expand legacy checklist text</summary>

**Hour 1:** Skim CLAUDE §15; skim types; base URL; routes; sockets; `.env`.

**Hour 2:** `npm install`; `MONGODB_URI`; `npm run dev`; `curl /health`; `npm run build`.

**Hour 3:** Atlas `incidents` collection; field shape.

**Hour 4:** POST detections / demo; invalid → 400; GET list.

**Hour 5–6:** Five `event_type` engine checks.

**Hour 7:** GET by id; 404 fake id.

**Hour 8:** PATCH all statuses; verify:socket.

**Hour 9:** seed or multiple POSTs; restart; CORS.

**Hour 10:** HANDOFF + URLs + verify scripts + voice note.

```bash
cd backend && npm run verify:api
cd backend && npm run verify:socket
```

</details>

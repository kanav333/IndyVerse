# Demo URLs (Person 2 — fill for your team)

**H1.3 — Base URL for API + Socket.IO**

| Who | Base URL | Notes |
|-----|----------|--------|
| Laptop only | `http://localhost:3001` | Person 3 dashboard dev server points API here. |
| iPhone on same Wi‑Fi | `http://<YOUR_LAPTOP_LAN_IP>:3001` | Replace with your Mac’s IP (see below). Same URL for REST and Socket.IO (path `/socket.io/`). |

**Find your LAN IP (macOS):** System Settings → Network → Wi‑Fi → Details → IP address, or run: `ipconfig getifaddr en0`

**Person 1 (AI)** should `POST` detections to:

`http://<BASE_URL>/api/detections`

**Person 3 (dashboard)** should use `<BASE_URL>` for fetch and Socket.IO client.

---

**Atlas — quick check**

1. [cloud.mongodb.com](https://cloud.mongodb.com) → your project → **Database** → **Browse Collections**.
2. Database name from your URI (e.g. `indyverse`) → collection **`incidents`**.
3. Open a document: confirm `incident_id`, `severity`, `status`, `location`, `recommended_responders`, etc.

---

**Confidence scripts** (server running, from `backend/`):

```bash
npm run verify:statuses   # cycle PATCH: awaiting_review → confirmed → false_positive → closed
npm run verify:engine     # POST all five event_type values (creates 5 incidents)
```

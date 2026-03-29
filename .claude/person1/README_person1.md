# Person 1 — repo layout

Use this tree for recordings, experiments, and code so nothing mixes with teammates’ work.

## Structure

```
person1/
  mobile/           # iPhone / mobile web camera page
  backend/          # Node ingestion API (routes/, uploads/, samples/)
  ml/               # notebooks, training scripts, models, datasets
  outputs/          # logs and prediction artifacts (gitignore large blobs if needed)
  README_person1.md
```

## Mobile

- Serve the page from Person1: **`node server.js`** then open **`http://<Mac-LAN-IP>:3002/`** or your **ngrok `https://…`** URL — not `file://`.
- **`index.html` chooses the pipeline automatically:** **`https://` (including ngrok) or known tunnel hostnames** → **`app.js`** (JPEG frames over `POST /api/frame`). **Plain `http://` on a private LAN IP** → **`main.bundle.mjs`** (WebRTC). Ngrok only tunnels HTTP; it cannot forward WebRTC UDP to mediasoup, so **JPEG mode is required for ngrok demos**. Override: `?mode=jpeg` or `?mode=webrtc`.
- After editing `mobile/main.mjs`, rebuild: `cd .claude/person1/backend && npm run build:mobile`.
- **iPhone camera:** Start requests camera **before** the health check so Safari keeps a valid user gesture.
- `main.mjs` / `main.bundle.mjs` — WebRTC; `app.js` — JPEG streaming.

## Backend

- `server.js` — replace stub with Express + Socket.IO per team contract.
- `routes/` — HTTP routes for health, uploads, etc.
- `uploads/` — incoming frames or chunks (do not commit large files).
- `samples/` — small fixture clips or JSON for local tests.

## ML / data

- `notebooks/` — EDA and labeling notes.
- `scripts/` — preprocessing and inference glue.
- `models/` — exported weights or ONNX (prefer Git LFS or external storage for big files).
- `data/raw/` — scenario-labeled capture folders (see below).
- `data/processed/`, `train/`, `test/` — splits after preprocessing.

### Raw scenario folders (`ml/data/raw/`)

| Folder | Intent |
|--------|--------|
| `normal_activity/` | Baseline, no incident |
| `non_emergency_downward_motion/` | Bending, sitting, benign drops |
| `possible_fight/` | Altercation stretch |
| `verbal_distress_or_conflict/` | Loud argument, non-physical |
| `crowd_disturbance/` | Group motion / chaos |
| `person_down_with_bystander_attention/` | Down + others reacting |
| `help_seeking_behavior/` | Gestures / “help” without full audio pipeline |
| `distress_audio_event/` | Audio-only or audio-primary distress |
| `fight_with_distress_audio/` | Visual + audio escalation |
| `collapse_with_bystander_distress/` | Collapse + witness reaction |

## Outputs

- `outputs/logs/` — run logs, metrics.
- `outputs/predictions/` — batch inference exports.

## Run stub backend

```bash
cd person1/backend && node server.js
```

## WebRTC live video (Option B)

- **Person1** runs **mediasoup**: iPhone publishes one H.264 video track; the **dashboard** subscribes with `mediasoup-client` (see main app `VITE_PERSON1_URL`).
- **Inference**: RTP is sampled to JPEG via **FFmpeg** (`frameSampler.js`) on the same producer, then the existing `cv_infer.py` pipeline runs (`runPipelineAfterSave`, no Socket.IO thumbnail relay).
- **Env**: `MEDIASOUP_ANNOUNCED_IP` — set to your Mac **LAN IP** if autodetection is wrong for ICE (iPhone must reach this host). `USE_WEBRTC=0` disables mediasoup init (JPEG `POST /api/frame` still works via legacy `app.js` if you switch the script back).
- **Mobile**: `mobile/index.html` loads `main.mjs` (WebRTC). Legacy JPEG mode: change the script to `app.js`.
- **Dashboard**: set `VITE_PERSON1_URL` in `frontend/.env` to the **same base URL** the phone uses (no `:3002` on **HTTPS ngrok** — e.g. `VITE_PERSON1_URL=https://abc123.ngrok-free.app`). For LAN HTTP use `http://192.168.x.x:3002`.

Requirements: **FFmpeg** on the Mac running Person1 (for frame sampling). Open UDP **40000–49999** (or `MEDIASOUP_RTC_MIN_PORT` / `MAX`) if the firewall blocks mediasoup.

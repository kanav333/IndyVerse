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

- Open `mobile/index.html` via a static server (or integrate into the main Vite app later).
- `app.js` — camera preview; add frame interval + socket/HTTP to team backend.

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

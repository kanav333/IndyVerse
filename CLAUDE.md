# CLAUDE.md

## Project Name
IndyVerse Response

## One-Line Summary
IndyVerse Response is a real-time AI emergency coordination prototype that uses iPhone camera/audio feeds to detect incidents like falls, person-down events, distress calls, and possible altercations, then generates an incident card, recommends responders, and suggests the most appropriate nearby medical destination through a live dashboard.

---

# 1. Project Purpose

This project is being built for a hackathon as an end-to-end prototype.

The goal is not to build a full production-grade city emergency system.

The goal is to demonstrate a believable and technically strong workflow:

iPhone camera feed -> backend ingestion -> AI detection -> incident generation -> responder recommendation -> hospital recommendation -> dashboard alert -> optional voice alert

We are positioning IndyVerse Response as an AI-assisted emergency coordination layer, not as a replacement for 911 dispatch.

Human review remains in the loop.

---

# 2. Finalized MVP Scope

## Core MVP Features
We are building the following features for the hackathon demo:

1. Live or near-real-time iPhone camera feed into laptop/backend
2. Video-based incident detection for:
   - fall / collapse
   - person down / lying down
   - motionless person
   - possible altercation (stretch)
3. Optional audio distress support:
   - scream / distress sound
   - keywords like "help"
4. Incident fusion into one actionable incident card
5. Severity scoring
6. Responder recommendation:
   - EMS
   - EMS + Police
   - Fire + EMS
   - Monitor only
7. Hospital / urgent care destination recommendation
8. Operator dashboard showing live incidents
9. Human-in-the-loop confirm / reject workflow
10. Optional AI-generated voice alert using ElevenLabs
11. Basic post-incident analytics / history view
12. Optional cloud deployment on Vultr for remote demo reliability

## Explicitly Out of Scope for Hackathon
Unless time remains, do NOT build:
- production-grade dispatch integrations
- actual 911 calling
- real hospital system integration
- perfect fight detection
- advanced authentication / user accounts
- fully scalable multi-camera infrastructure
- large custom ML models trained from scratch
- forcing blockchain/on-chain components where they do not fit

---

# 3. Product Positioning

## What This Is
IndyVerse Response is an AI-assisted emergency intelligence and coordination prototype.

It detects potential emergencies from video/audio feeds, generates structured incident cards, recommends the most appropriate responder mix, suggests a best-fit medical destination, and can optionally narrate incident alerts using AI voice.

## What This Is Not
IndyVerse Response is NOT:
- an autonomous dispatch platform
- a replacement for emergency operators
- a fully deployed government system
- a medical diagnosis engine

---

# 4. Finalized Hackathon Architecture

## Simple Architecture

### On iPhone
- Safari / Chrome web app
- captures camera feed
- optionally captures microphone/audio
- sends frames or short chunks to backend

### On Backend (Laptop or Vultr)
- backend server receives frames
- AI model processes frames/audio
- incident engine makes decisions
- Gemini API can help summarize incident context
- ElevenLabs can generate voice alert narration
- MongoDB Atlas stores incidents and history
- dashboard frontend displays alerts

### Communication
- same Wi-Fi network for local demo
- local IP address for quick setup
- real-time socket connection
- optional deployment to Vultr for stable external access

## End-to-End Flow
iPhone camera page -> frame streaming -> backend ingestion -> CV/audio inference -> event fusion -> incident engine -> Gemini-assisted summary -> dashboard update -> operator review -> responder/hospital recommendation -> optional ElevenLabs voice alert -> incident stored in MongoDB Atlas

---

# 5. Revised Tech Stack

## Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- Socket.IO client
- Leaflet or Google Maps for map display

## Mobile Camera Input
- Mobile web page in Safari / Chrome
- browser camera APIs:
  - getUserMedia
  - canvas frame capture
- socket or HTTP frame transmission

## Backend
- Node.js
- Express
- Socket.IO

## AI / ML / Computer Vision
Preferred approach:
- Python service or lightweight Python scripts
- OpenCV
- pretrained detection / pose / motion logic
- rule-based fusion logic

## LLM / Incident Summarization
- Google Gemini API
- used for:
  - incident summary generation
  - operator-friendly explanation text
  - possible responder rationale text
  - optional post-incident report summary

## Voice / Audio Output
- ElevenLabs
- used for:
  - natural-language spoken incident alerts
  - narrated operator alerts
  - optional hospital pre-arrival spoken notification demo

## Database / Persistence
- MongoDB Atlas
- used for:
  - incidents
  - event logs
  - camera metadata
  - hospital recommendations
  - review status
  - analytics history

## Deployment / Hosting
- Vultr
- used for:
  - backend hosting if needed
  - dashboard hosting if needed
  - stable remote demo endpoint
  - optional GPU/compute if inference needs cloud support

## Mapping / Routing
- Leaflet for visualization
- mocked route ETA logic or simple distance-based routing
- Indianapolis hospital dataset stored in MongoDB Atlas or JSON seed files

## Solana
- not part of MVP
- do not force it into the architecture unless a late-stage idea clearly needs auditability, identity, or incentive mechanics

---

# 6. Why These Sponsor Technologies Fit

## ElevenLabs Fit
ElevenLabs gives the product a voice.

Use it to generate:
- spoken incident alerts
- operator briefing narration
- “High-priority medical incident detected near downtown Indianapolis” type audio output

This improves immersion and gives a strong sponsor-tech angle without changing core architecture.

## Gemini API Fit
Gemini is a natural fit for turning raw detection output into:
- human-readable incident summaries
- concise operator explanations
- recommended responder rationale
- short after-action summaries

Gemini should sit above structured detection results, not replace CV models.

## MongoDB Atlas Fit
MongoDB Atlas is a clean fit for hackathon persistence because incidents are naturally document-shaped.

Store:
- incident object
- nested evidence metadata
- summary
- responder recommendation
- timeline
- review notes

## Vultr Fit
Vultr is optional but useful if:
- local network access becomes unstable
- team wants a hosted demo endpoint
- backend or dashboard needs external availability
- inference or backend needs more reliable deployment

---

# 7. Core Product Modules

## Module A — Mobile Camera Web App
Purpose:
- access iPhone camera
- preview live camera
- send frames to backend

Responsibilities:
- request camera permission
- optionally request microphone permission
- capture one frame every 500ms to 1000ms
- send frames to backend over socket or HTTP
- show connection status

## Module B — Ingestion Layer
Purpose:
- receive incoming frames/audio from iPhone
- normalize payload
- forward to AI inference

Responsibilities:
- receive frame payload
- tag with timestamp and camera_id
- store recent frame buffer if needed
- forward to inference layer

## Module C — AI Inference Layer
Purpose:
- detect emergency-like events from incoming frames/audio

Responsibilities:
- detect person
- detect possible fall / collapse
- detect person down
- detect motionless persistence
- optional distress audio detection
- emit structured detection results

## Module D — Incident Engine
Purpose:
- transform detections into incidents

Responsibilities:
- deduplicate noisy events
- fuse vision/audio signals
- assign severity
- choose responder recommendation
- choose hospital recommendation
- update incident status

## Module E — Gemini Summary Layer
Purpose:
- convert structured incident data into concise, readable summaries

Responsibilities:
- generate operator-facing summary
- generate explanation of why system flagged event
- generate optional after-action summary text

## Module F — ElevenLabs Voice Layer
Purpose:
- convert incident summaries into spoken alert audio

Responsibilities:
- synthesize incident alert speech
- optionally play alert in dashboard
- keep voice alerts concise and non-blocking

## Module G — Dashboard Frontend
Purpose:
- display active incidents to operator

Responsibilities:
- show incident queue
- show map
- show incident detail panel
- allow confirm / reject
- display responder/hospital recommendation
- optionally play voice alert
- show incident history / analytics

## Module H — Analytics / History
Purpose:
- make the demo feel complete

Responsibilities:
- list prior incidents
- show false positives
- show severity breakdown
- show hotspot or summary metrics if time allows

## Module I — Persistence Layer
Purpose:
- store incidents and system activity

Responsibilities:
- save incidents to MongoDB Atlas
- save review updates
- save recommendation history
- support analytics queries

---

# 8. Detection Philosophy

We are not building one giant model.

We are building a practical multimodal pipeline.

## Video Side
We care about:
- person detection
- posture / person-down logic
- motion persistence
- fall-like transitions
- altercation likelihood (stretch)

## Audio Side
We care about:
- distress sounds
- scream-like events
- "help" keyword detection if possible

## Fusion Layer
The system combines:
- visual confidence
- audio confidence
- time persistence
- posture / motion state

Then it creates:
- incident type
- severity
- recommendation
- summary prompt payload for Gemini
- optional voice output payload for ElevenLabs

---

# 9. Main Incident Types for MVP

## Primary Supported Incident Types
1. possible_fall
2. person_down
3. medical_collapse
4. possible_altercation (stretch)
5. distress_audio_only (low confidence / monitor)

## Example Incident Classes Shown in Dashboard
- Medical Emergency
- Possible Violent Altercation
- Needs Review
- False Positive
- Closed Incident

---

# 10. Severity Logic

Severity should be simple and explainable.

## Low
- weak single signal
- no persistence
- no distress audio
- uncertain event

## Medium
- strong visual signal
- or audio + visual moderate confidence
- person down but brief duration

## High
- strong fall/collapse confidence
- person remains down
- distress audio present
- high certainty of medical emergency

---

# 11. Responder Recommendation Logic

Use simple rule-based logic for hackathon.

## Example Rules

### Rule 1
If fall/collapse detected and person remains down:
-> EMS

### Rule 2
If collapse occurs in public / suspicious context:
-> EMS + Police

### Rule 3
If altercation likelihood high and injury likely:
-> Police + EMS

### Rule 4
If smoke/fire context ever added:
-> Fire + EMS

### Rule 5
If confidence is low:
-> Monitor only

Gemini may help convert the recommendation into readable text, but the core recommendation logic should remain deterministic.

---

# 12. Hospital Recommendation Logic

Hospital recommendation does not need to be perfect.

It needs to be believable.

## Inputs
- incident severity
- incident type
- location
- mocked route ETA
- mocked hospital capability

## Outputs
- recommended destination
- backup destination
- ETA
- reason

## Example Rules
- high severity trauma-like cases -> trauma-capable ER
- moderate medical emergency -> nearest ER
- lower severity -> urgent care if appropriate

---

# 13. Main Dashboard Layout

## Dashboard Panels

### Panel 1 — Live Map
Shows:
- incident markers
- hospital markers
- route preview
- camera source location

### Panel 2 — Incident Queue
Shows:
- active incidents
- severity
- confidence
- status
- timestamp

### Panel 3 — Incident Detail View
Shows:
- image/frame preview
- incident summary
- severity
- responder recommendation
- destination recommendation
- confirm/reject controls

### Panel 4 — System / History / Analytics
Shows:
- recent incidents
- feed status
- false positives
- summary counts

### Optional Panel 5 — Voice Alert
Shows:
- most recent spoken alert text
- play / replay control for ElevenLabs narration

---

# 14. Main Workflow

## Step 1
Operator opens dashboard on laptop.

## Step 2
User opens mobile camera page on iPhone on same Wi-Fi.

## Step 3
iPhone begins sending frames to backend.

## Step 4
Backend sends frames to AI inference layer.

## Step 5
AI emits detection events.

## Step 6
Incident engine fuses detections into incident.

## Step 7
Gemini generates a polished summary.

## Step 8
Dashboard receives incident through socket.

## Step 9
Optional ElevenLabs voice alert is generated and played.

## Step 10
Operator reviews incident.

## Step 11
System shows responder and destination recommendation.

## Step 12
Incident is confirmed, rejected, or marked false positive.

## Step 13
Incident and review state are saved to MongoDB Atlas.

---

# 15. Shared Team Contracts

These JSON shapes must remain stable unless the whole team agrees to change them.

## Detection Event Contract
```json
{
  "camera_id": "iphone_cam_1",
  "timestamp": "2026-03-27T18:22:10",
  "location": {
    "lat": 39.7684,
    "lng": -86.1581
  },
  "event_type": "possible_fall",
  "confidence": 0.88,
  "audio_distress": true,
  "motionless_duration": 7
}
```

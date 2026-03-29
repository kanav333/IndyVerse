"""
Gemini Vision Analyzer for IndyVerse Response
----------------------------------------------
Sends each camera frame to Google Gemini Vision API for dynamic,
open-ended scene understanding.  Gemini reads the actual image and
decides what is happening — no hardcoded rules required.

Hour 7 addition: keyword parsing layer.
  parse_scene_keywords()         — extracts matched keywords from Gemini text
  score_from_keywords()          — returns net confidence delta
  get_event_hint_from_keywords() — returns strongest event_type hint

Usage (called from cv_infer.py):
    from gemini_analyzer import analyze_with_gemini
    result = analyze_with_gemini(frame_path, scene_context)
    # result is None if API unavailable → caller falls back to CV rules

Environment variable required:
    GEMINI_API_KEY=<your-key>
"""

import os
import sys
import json
import base64
import re
from typing import Optional, List, Dict

# ── Import Gemini SDK — suppress any stdout noise from the library ─
import io as _io
_stdout_saved = sys.stdout
sys.stdout = _io.StringIO()
try:
    import google.generativeai as genai
    _GEMINI_AVAILABLE = True
except ImportError:
    _GEMINI_AVAILABLE = False
finally:
    sys.stdout = _stdout_saved

# ─────────────────────────────────────────────────────────────────
# Hour 7 — Keyword → score mapping
# Keywords parsed from Gemini's scene_description + reason text.
# Positive delta = raises danger confidence; negative = lowers it.
# ─────────────────────────────────────────────────────────────────

KEYWORD_DANGER_MAP: Dict[str, float] = {
    # Strong danger signals
    "lying":        +0.20,
    "collapsed":    +0.25,
    "unconscious":  +0.30,
    "motionless":   +0.20,
    "unresponsive": +0.25,
    "fight":        +0.20,
    "fighting":     +0.20,
    "punching":     +0.25,
    "hitting":      +0.20,
    "striking":     +0.20,
    "attacking":    +0.25,
    "shoving":      +0.15,
    "pushing":      +0.15,
    "struggling":   +0.15,
    "choking":      +0.25,
    "seizure":      +0.30,
    "injured":      +0.25,
    "blood":        +0.30,
    "help":         +0.15,
    "distress":     +0.20,
    "screaming":    +0.20,
    "yelling":      +0.10,
    "aggress":      +0.20,   # covers aggressive / aggression
    "altercation":  +0.25,
    "assault":      +0.30,
    "crawling":     +0.10,
    "emergency":    +0.20,
    "danger":       +0.15,
    "concern":      +0.05,
    "worried":      +0.05,
    "ground":       +0.10,   # "on the ground"
    "floor":        +0.10,   # "on the floor"
    "weapon":       +0.35,
    "knife":        +0.35,
    "gun":          +0.40,

    # Safe signals — reduce danger confidence
    "standing":     -0.10,
    "sitting":      -0.10,
    "walking":      -0.10,
    "talking":      -0.05,
    "conversation": -0.10,
    "normal":       -0.15,
    "relaxed":      -0.15,
    "calm":         -0.15,
    "exercising":   -0.10,
    "working":      -0.10,
    "computer":     -0.10,
    "desk":         -0.10,
    "smiling":      -0.10,
    "laughing":     -0.05,
    "reading":      -0.10,
    "typing":       -0.10,
    "sleeping":     -0.05,   # could be danger on floor, but bed context = safe
}

# Maps a keyword to the event_type it most strongly suggests.
# Used to override a safe CV result when Gemini clearly sees danger.
KEYWORD_EVENT_HINTS: Dict[str, str] = {
    "lying":        "person_down",
    "collapsed":    "medical_collapse",
    "unconscious":  "person_unconscious",
    "unresponsive": "person_unconscious",
    "fight":        "possible_fight",
    "fighting":     "possible_fight",
    "punching":     "altercation",
    "hitting":      "altercation",
    "striking":     "altercation",
    "attacking":    "altercation",
    "assault":      "altercation",
    "aggress":      "possible_fight",
    "shoving":      "possible_fight",
    "pushing":      "possible_fight",
    "struggling":   "possible_fight",
    "seizure":      "seizure_suspected",
    "choking":      "person_choking",
    "help":         "distress_signal",
    "screaming":    "distress_signal",
    "weapon":       "weapon_visible",
    "knife":        "weapon_visible",
    "gun":          "weapon_visible",
}

# Event priority used when multiple keyword hints conflict — higher index wins.
_EVENT_PRIORITY = [
    "distress_signal",
    "person_down",
    "person_unconscious",
    "possible_fight",
    "altercation",
    "medical_collapse",
    "seizure_suspected",
    "person_choking",
    "weapon_visible",
]


def parse_scene_keywords(text: str) -> List[Dict]:
    """
    Scan Gemini's scene description / reason text for known keywords.

    Returns a list of dicts:
        [{"keyword": "lying", "delta": 0.20, "label": "person_down"}, ...]

    Only tokens actually present in the text are included.
    """
    if not text:
        return []

    text_lower = text.lower()
    matched = []

    for keyword, delta in KEYWORD_DANGER_MAP.items():
        if keyword in text_lower:
            matched.append({
                "keyword": keyword,
                "delta":   delta,
                "label":   KEYWORD_EVENT_HINTS.get(keyword),
            })

    return matched


def score_from_keywords(matched_keywords: List[Dict]) -> float:
    """Return net confidence delta from all matched keywords."""
    return sum(item["delta"] for item in matched_keywords)


def get_event_hint_from_keywords(matched_keywords: List[Dict]) -> Optional[str]:
    """
    Return the highest-priority event_type suggested by matched keywords.
    Returns None when no keyword event hint is present.
    """
    hints = {item["label"] for item in matched_keywords if item.get("label")}
    for event in reversed(_EVENT_PRIORITY):
        if event in hints:
            return event
    return None


# ── Prompt sent to Gemini Vision on every frame ──────────────────
_SYSTEM_PROMPT = """You are an AI emergency-response analyst watching a live camera feed.

Your job is to look at this single camera frame and determine whether anything dangerous
or medically concerning is happening. Think holistically about the entire scene —
do not just look for one specific pattern.

You must respond with ONLY a raw JSON object — no markdown fences, no explanation.

JSON schema (all fields required):
{
  "is_danger": <true|false>,
  "event_type": "<snake_case label — see list below or invent one>",
  "confidence": <0.0–1.0>,
  "severity": "<low|medium|high>",
  "reason": "<1-2 sentence plain-English description of what you see>",
  "scene_description": "<brief neutral description of the full scene>",
  "recommended_responder": "<EMS | EMS + Police | Police | Fire + EMS | Monitor | None>"
}

Common event_type values:
  SAFE:   normal_activity, person_sitting, person_standing, person_walking,
          person_exercising, person_bending, calm_conversation, person_sleeping_bed
  DANGER: person_collapsed, person_down, possible_fall, medical_emergency,
          possible_fight, altercation, aggressive_behavior, distress_signal,
          person_down_motionless, crowd_disturbance, person_unconscious,
          person_choking, seizure_suspected, weapon_visible, fire_or_smoke
  Use any snake_case label that best describes the situation if none fit.

Rules for classification:
- SAFE: person sitting on a chair/sofa/bed, person walking, person talking,
        person smiling/relaxed, normal office/home/classroom activity,
        person exercising intentionally (push-ups, stretching)
- DANGER: person lying motionless on the floor (NOT in a bed), person collapsed,
          person showing signs of distress (holding head/chest, calling for help),
          two or more people in physical altercation (hitting, grabbing aggressively),
          person visibly injured, unconscious, or seizing
- When in doubt: prefer SAFE to avoid false alarms, but flag at low confidence

Confidence guide:
  0.9+ = unmistakable evidence
  0.7–0.9 = clear signs
  0.5–0.7 = possible, not certain
  below 0.5 = very uncertain — prefer is_danger: false
"""


def _key_from_env():
    """Return GEMINI_API_KEY from environment, or None."""
    return os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")


def _encode_image(frame_path: str) -> str:
    """Return base64-encoded JPEG bytes."""
    with open(frame_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")


def _extract_json(text: str) -> dict:
    """
    Extract the first JSON object from Gemini's response.
    Handles markdown code fences, trailing text, etc.
    """
    # Strip markdown fences if present
    text = re.sub(r"```(?:json)?", "", text).strip()

    # Find first { … } block
    start = text.find("{")
    end   = text.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError(f"No JSON object found in response: {text[:200]}")

    return json.loads(text[start: end + 1])


def analyze_with_gemini(frame_path: str, scene_context: dict) -> Optional[dict]:
    """
    Send frame to Gemini Vision and return a structured detection result.

    Args:
        frame_path:    Absolute path to the saved JPEG frame.
        scene_context: Dict with keys:
                         num_people (int), motion_intensity (float),
                         camera_id (str), timestamp (str)

    Returns:
        Detection dict (same shape as cv_infer.py output), or None on failure.
    """
    if not _GEMINI_AVAILABLE:
        print("gemini_analyzer: google-generativeai not installed", file=sys.stderr)
        return None

    api_key = _key_from_env()
    if not api_key:
        print("gemini_analyzer: GEMINI_API_KEY not set — skipping Gemini", file=sys.stderr)
        return None

    if not os.path.exists(frame_path):
        print(f"gemini_analyzer: frame not found: {frame_path}", file=sys.stderr)
        return None

    try:
        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-flash-latest")

        # Build a context line to help Gemini
        num_people = scene_context.get("num_people", "unknown")
        motion     = scene_context.get("motion_intensity", 0.0)
        context_note = (
            f"\n\nAdditional sensor context:\n"
            f"  - People detected by YOLOv8: {num_people}\n"
            f"  - Optical-flow motion level: {motion:.1f}/100 "
            f"(0=completely still, 100=very rapid movement)"
        )

        # Encode image
        image_data = _encode_image(frame_path)

        # Send to Gemini
        response = model.generate_content([
            _SYSTEM_PROMPT + context_note,
            {"mime_type": "image/jpeg", "data": image_data},
        ])

        raw_text = response.text.strip()
        print(f"gemini_analyzer raw response: {raw_text[:300]}", file=sys.stderr)

        gemini_result = _extract_json(raw_text)

        # Normalise / validate fields
        is_danger   = bool(gemini_result.get("is_danger", False))
        event_type  = str(gemini_result.get("event_type", "normal_activity"))
        confidence  = float(gemini_result.get("confidence", 0.5))
        severity    = str(gemini_result.get("severity", "low"))
        reason      = str(gemini_result.get("reason", ""))
        scene_desc  = str(gemini_result.get("scene_description", ""))
        responder   = str(gemini_result.get("recommended_responder", "None"))

        # ── Keyword parsing (Hour 7) ─────────────────────────────
        combined_text = f"{scene_desc} {reason}".strip()
        keyword_matches = parse_scene_keywords(combined_text)
        keyword_score   = score_from_keywords(keyword_matches)
        keyword_hint    = get_event_hint_from_keywords(keyword_matches)

        print(
            f"gemini_analyzer keywords: {[k['keyword'] for k in keyword_matches]} "
            f"score_delta={keyword_score:+.2f} hint={keyword_hint}",
            file=sys.stderr,
        )

        # Build detection dict matching the shared contract
        detection = {
            "camera_id":      scene_context.get("camera_id", "unknown"),
            "timestamp":      scene_context.get("timestamp", ""),
            "event_type":     event_type,
            "confidence":     round(confidence, 2),
            "audio_distress": False,
            "model_version":  "gemini-flash-latest-vision-v1",
            "severity":       severity,
            "gemini_analysis": {
                "is_danger":             is_danger,
                "scene_description":     scene_desc,
                "reason":                reason,
                "recommended_responder": responder,
                "detection_method":      "gemini_vision",
                "people_detected":       num_people,
                "motion_intensity":      round(motion, 2),
            },
            # Hour 7 — semantic keyword layer
            "gemini_scene_text": combined_text,
            "keyword_labels":    keyword_matches,
            "keyword_score":     round(keyword_score, 3),
            "summary": combined_text if combined_text else f"Event detected: {event_type}",
        }

        if "down" in event_type or "collapse" in event_type or "fall" in event_type:
            detection["motionless_duration"] = 1

        return detection

    except Exception as exc:
        print(f"gemini_analyzer: error — {exc}", file=sys.stderr)
        return None

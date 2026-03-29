"""
OpenAI Vision Analyzer for IndyVerse Response
----------------------------------------------
Replaces Gemini Vision with GPT-4o Vision for scene understanding.

Sends each camera frame to OpenAI GPT-4o Vision and returns a structured
detection result in the exact same contract previously produced by
gemini_analyzer.py — so cv_infer.py and fusion_engine.py need zero changes
to the data they consume.

Keyword parsing layer (same as before):
    parse_scene_keywords()         — extracts matched keywords from GPT-4o text
    score_from_keywords()          — returns net confidence delta
    get_event_hint_from_keywords() — returns strongest event_type hint

Environment variable required:
    OPENAI_API_KEY=<your-key>
"""

import os
import sys
import json
import base64
import re
from typing import Optional, List, Dict

# ── Suppress stdout noise from openai SDK ─────────────────────────
import io as _io
_stdout_saved = sys.stdout
sys.stdout = _io.StringIO()
try:
    from openai import OpenAI
    _OPENAI_AVAILABLE = True
except ImportError:
    _OPENAI_AVAILABLE = False
finally:
    sys.stdout = _stdout_saved

# ─────────────────────────────────────────────────────────────────
# Keyword → danger score mapping  (unchanged from gemini_analyzer)
# ─────────────────────────────────────────────────────────────────

KEYWORD_DANGER_MAP: Dict[str, float] = {
    "lying":        +0.20, "collapsed":    +0.25, "unconscious":  +0.30,
    "motionless":   +0.20, "unresponsive": +0.25, "fight":        +0.20,
    "fighting":     +0.20, "punching":     +0.25, "hitting":      +0.20,
    "striking":     +0.20, "attacking":    +0.25, "shoving":      +0.15,
    "pushing":      +0.15, "struggling":   +0.15, "choking":      +0.25,
    "seizure":      +0.30, "injured":      +0.25, "blood":        +0.30,
    "help":         +0.15, "distress":     +0.20, "screaming":    +0.20,
    "yelling":      +0.10, "aggress":      +0.20, "altercation":  +0.25,
    "assault":      +0.30, "crawling":     +0.10, "emergency":    +0.20,
    "danger":       +0.15, "concern":      +0.05, "worried":      +0.05,
    "ground":       +0.10, "floor":        +0.10, "weapon":       +0.35,
    "knife":        +0.35, "gun":          +0.40,
    # Safe signals
    "standing":     -0.10, "sitting":      -0.10, "walking":      -0.10,
    "talking":      -0.05, "smiling":      -0.10, "laughing":     -0.10,
    "playing":      -0.05, "working":      -0.05, "relaxing":     -0.15,
    "phone":        -0.05, "eating":       -0.10, "drinking":     -0.05,
    "exercising":   -0.05, "stretching":   -0.05, "dancing":      -0.05,
    "normal":       -0.10, "calm":         -0.15, "safe":         -0.20,
    "fine":         -0.10, "okay":         -0.10,
}

# ─────────────────────────────────────────────────────────────────
# System prompt — identical to Gemini version
# ─────────────────────────────────────────────────────────────────

_SYSTEM_PROMPT = """You are an AI safety monitoring system for IndyVerse Response, an emergency coordination platform.

Analyze the image and determine if there is an emergency situation.

Respond with ONLY a valid JSON object — no markdown, no backticks, no extra text.

Required JSON fields:
{
  "is_danger": true or false,
  "event_type": one of: "normal_activity", "person_standing", "person_walking", "person_sitting",
                "person_exercising", "person_bending", "calm_conversation",
                "possible_fall", "medical_collapse", "person_down", "person_down_motionless",
                "person_unconscious", "medical_emergency", "seizure_suspected",
                "person_down_with_bystander_attention", "collapse_with_bystander_distress",
                "possible_fight", "altercation", "aggressive_behavior",
                "distress_signal", "help_seeking_behavior", "crowd_disturbance",
                "non_emergency_downward_motion",
  "confidence": float 0.0–1.0,
  "severity": "low", "medium", or "high",
  "scene_description": one concise sentence describing exactly what you see,
  "reason": one concise sentence explaining why you classified it as danger or safe,
  "recommended_responder": "EMS", "Police", "EMS + Police", "Fire + EMS", or "None"
}

Classification rules:
- Person lying still on floor → is_danger: true, medical_collapse or person_down
- Person falling → is_danger: true, possible_fall
- Two or more people in physical contact with aggression → is_danger: true, possible_fight
- Person crouching, bending, sitting → is_danger: false, non_emergency_downward_motion
- Person standing, walking, talking → is_danger: false, normal_activity
- Uncertainty → lean toward false with low confidence"""


# ─────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────

def _key_from_env() -> Optional[str]:
    return (os.environ.get("OPENAI_API_KEY") or "").strip() or None


def _encode_image(frame_path: str) -> str:
    with open(frame_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")


def _extract_json(text: str) -> dict:
    """Extract first JSON object from GPT-4o response text."""
    text = text.strip()
    # Strip markdown code fences if present
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end   = text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError(f"No JSON object found in: {text[:200]}")
    return json.loads(text[start:end + 1])


# ─────────────────────────────────────────────────────────────────
# Keyword parsing layer  (same interface as gemini_analyzer)
# ─────────────────────────────────────────────────────────────────

def parse_scene_keywords(text: str) -> List[Dict]:
    """
    Scan GPT-4o scene text for known danger/safe keywords.
    Returns list of {keyword, delta, label} dicts.
    """
    if not text:
        return []
    text_lower = text.lower()
    found = []
    for kw, delta in KEYWORD_DANGER_MAP.items():
        if kw in text_lower:
            found.append({
                "keyword": kw,
                "delta":   delta,
                "label":   "danger" if delta > 0 else "safe",
            })
    return found


def score_from_keywords(keywords: List[Dict]) -> float:
    """Sum keyword deltas → net danger score adjustment."""
    return round(sum(k["delta"] for k in keywords), 3)


def get_event_hint_from_keywords(keywords: List[Dict]) -> Optional[str]:
    """Return most specific event_type hint from keyword matches."""
    HINTS = {
        "collapsed": "medical_collapse", "unconscious": "person_unconscious",
        "seizure":   "seizure_suspected", "lying":      "person_down",
        "fighting":  "possible_fight",    "punching":   "possible_fight",
        "hitting":   "possible_fight",    "weapon":     "weapon_visible",
        "knife":     "weapon_visible",    "gun":        "weapon_visible",
        "screaming": "distress_signal",   "crawling":   "help_seeking_behavior",
    }
    for kw in keywords:
        if kw["keyword"] in HINTS and kw["delta"] > 0:
            return HINTS[kw["keyword"]]
    return None


# ─────────────────────────────────────────────────────────────────
# Main public API
# ─────────────────────────────────────────────────────────────────

def analyze_with_openai(frame_path: str, scene_context: dict) -> Optional[dict]:
    """
    Send frame to GPT-4o Vision and return a structured detection result.

    Args:
        frame_path:    Absolute path to the saved JPEG frame.
        scene_context: Dict with keys:
                         num_people (int), motion_intensity (float),
                         camera_id (str), timestamp (str)

    Returns:
        Detection dict (same shape as cv_infer.py output), or None on failure.
    """
    if not _OPENAI_AVAILABLE:
        print("openai_analyzer: openai package not installed — run: pip3 install openai",
              file=sys.stderr)
        return None

    api_key = _key_from_env()
    if not api_key:
        print("openai_analyzer: OPENAI_API_KEY not set — skipping OpenAI Vision",
              file=sys.stderr)
        return None

    if not os.path.exists(frame_path):
        print(f"openai_analyzer: frame not found: {frame_path}", file=sys.stderr)
        return None

    try:
        client = OpenAI(api_key=api_key)

        num_people = scene_context.get("num_people", "unknown")
        motion     = scene_context.get("motion_intensity", 0.0)
        camera_id  = scene_context.get("camera_id", "unknown")
        timestamp  = scene_context.get("timestamp", "")

        context_note = (
            f"\n\nAdditional sensor context:\n"
            f"  - People detected by YOLOv8: {num_people}\n"
            f"  - Optical-flow motion level: {motion:.1f}/100 "
            f"(0=completely still, 100=very rapid movement)\n"
            f"  - Camera ID: {camera_id}\n"
            f"  - Timestamp: {timestamp}"
        )

        image_b64 = _encode_image(frame_path)

        response = client.chat.completions.create(
            model="gpt-4o-mini",   # fast + cheap; swap to gpt-4o for max accuracy
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "text",
                            "text": _SYSTEM_PROMPT + context_note,
                        },
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:image/jpeg;base64,{image_b64}",
                                "detail": "low",   # faster + cheaper; use "high" for demos
                            },
                        },
                    ],
                }
            ],
            max_tokens=400,
            temperature=0.1,
        )

        raw_text = response.choices[0].message.content.strip()
        print(f"openai_analyzer raw response: {raw_text[:300]}", file=sys.stderr)

        openai_result = _extract_json(raw_text)

        # Validate + normalise fields
        is_danger   = bool(openai_result.get("is_danger", False))
        event_type  = str(openai_result.get("event_type", "normal_activity"))
        confidence  = float(openai_result.get("confidence", 0.5))
        severity    = str(openai_result.get("severity", "low"))
        reason      = str(openai_result.get("reason", ""))
        scene_desc  = str(openai_result.get("scene_description", ""))
        responder   = str(openai_result.get("recommended_responder", "None"))

        confidence = max(0.0, min(1.0, confidence))

        # Keyword layer — boost/reduce confidence from text
        combined_text = f"{scene_desc} {reason}"
        keywords      = parse_scene_keywords(combined_text)
        kw_delta      = score_from_keywords(keywords)
        kw_hint       = get_event_hint_from_keywords(keywords)

        # Use keyword event hint only when OpenAI is uncertain
        if kw_hint and confidence < 0.70:
            event_type = kw_hint

        # Build detection dict — identical contract to gemini_analyzer output
        detection = {
            "camera_id":   camera_id,
            "timestamp":   timestamp,
            "event_type":  event_type,
            "confidence":  round(min(confidence + max(kw_delta, 0), 1.0), 2),
            "is_danger":   is_danger,
            "severity":    severity,
            "audio_distress": False,
            "model_version":  "openai_gpt4o_vision_v1",
            "recommended_responder": responder,
            "gemini_analysis": {          # kept as "gemini_analysis" for fusion compat
                "is_danger":         is_danger,
                "scene_description": scene_desc,
                "reason":            reason,
                "severity":          severity,
                "recommended_responder": responder,
            },
            "gemini_scene_text": f"{scene_desc} — {reason}" if scene_desc else reason,
            "keyword_labels": keywords,
            "keyword_score":  kw_delta,
        }

        print(
            f"openai_analyzer: ✓  event={event_type}  "
            f"danger={is_danger}  conf={confidence:.2f}  sev={severity}",
            file=sys.stderr,
        )
        return detection

    except Exception as e:
        err = str(e)
        if "invalid_api_key" in err.lower() or "401" in err or "Incorrect API key" in err:
            print(f"openai_analyzer: ❌  API key invalid — {err[:120]}", file=sys.stderr)
        elif "quota" in err.lower() or "429" in err:
            print(f"openai_analyzer: ⚠️  quota/rate-limit — {err[:120]}", file=sys.stderr)
        elif "model" in err.lower() and ("not found" in err.lower() or "404" in err):
            print(f"openai_analyzer: ❌  model not found — {err[:120]}", file=sys.stderr)
        else:
            print(f"openai_analyzer: error — {err[:200]}", file=sys.stderr)
        return None


# ── Backward-compat alias so any code still calling analyze_with_gemini works ─
analyze_with_gemini = analyze_with_openai

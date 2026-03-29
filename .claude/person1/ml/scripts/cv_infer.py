#!/usr/bin/env python3
"""
IndyVerse Response — Frame Inference Script  (Hour 12 — Final Demo Polish)
============================================================================
Hybrid pipeline:
  1. Fast local CV  (YOLOv8 + MediaPipe + optical flow)  — always runs, <1 s
  2. Gemini Vision  (Google Generative AI)               — scene understanding
  3. Hour 8 Fusion Engine                                — weighted score fusion
                                                           + binary agreement
                                                           → final class + reason
  4. CV rule-based  (cv_detector.classify_danger)        — fallback when Gemini
                                                           is unavailable or fails
  5. Hour 12 Smoother                                    — 3-frame averaging,
                                                           danger majority vote,
                                                           min confidence gate,
                                                           cooldown timer

The script outputs a single JSON object to stdout.
All diagnostic / log lines go to stderr so the Node backend never sees them.

CLI:
    python3 cv_infer.py --frame_path <path> --camera_id <id> --timestamp <iso>
"""

import argparse
import json
import sys
import os
import cv2
from pathlib import Path

sys.path.append(str(Path(__file__).parent))

# ── Local CV pipeline ────────────────────────────────────────────
try:
    from cv_detector import CVDetector
    _CV_AVAILABLE = True
except ImportError as e:
    print(f"cv_infer: failed to import CVDetector: {e}", file=sys.stderr)
    _CV_AVAILABLE = False

# ── OpenAI Vision analyzer + keyword layer ────────────────────────
try:
    from openai_analyzer import (
        analyze_with_openai as analyze_with_gemini,   # alias keeps rest of pipeline unchanged
        parse_scene_keywords,
        score_from_keywords,
        get_event_hint_from_keywords,
    )
    _GEMINI_MODULE_AVAILABLE = True
except ImportError as e:
    print(f"cv_infer: failed to import openai_analyzer: {e}", file=sys.stderr)
    _GEMINI_MODULE_AVAILABLE = False

# ── Hour 8 Fusion Engine ─────────────────────────────────────────
try:
    from fusion_engine import fuse as fusion_fuse
    _FUSION_AVAILABLE = True
except ImportError as e:
    print(f"cv_infer: failed to import fusion_engine: {e}", file=sys.stderr)
    _FUSION_AVAILABLE = False

# ── Hour 9 JSON Builder ───────────────────────────────────────────
try:
    from json_builder import build_output, print_detection
    _JSON_BUILDER_AVAILABLE = True
except ImportError as e:
    print(f"cv_infer: failed to import json_builder: {e}", file=sys.stderr)
    _JSON_BUILDER_AVAILABLE = False

# ── Hour 12 Smoother ──────────────────────────────────────────────
try:
    from smoother import smooth as smoother_smooth
    _SMOOTHER_AVAILABLE = True
except ImportError as e:
    print(f"cv_infer: failed to import smoother: {e}", file=sys.stderr)
    _SMOOTHER_AVAILABLE = False

# ── Cached detector (single process lifetime) ────────────────────
_DETECTOR = None


def get_detector():
    global _DETECTOR
    if _DETECTOR is None and _CV_AVAILABLE:
        _DETECTOR = CVDetector(yolo_model="yolov8n.pt")
    return _DETECTOR


# ────────────────────────────────────────────────────────────────
# Fast local CV pass — always runs, gives scene context to Gemini
# ────────────────────────────────────────────────────────────────

def run_local_cv(frame, camera_id, timestamp):
    """
    Run YOLOv8 person detection + MediaPipe pose + optical flow.

    Returns (scene_dict, cv_classify_result, cv_detection_dict).
      scene_dict        — raw scene understanding (people, poses, motion)
      cv_classify_result — raw classify_danger() output (is_danger, confidence, reason…)
      cv_detection_dict  — full built detection dict (used as fallback / fusion base)
    """
    detector = get_detector()
    if detector is None:
        return None, None, None

    scene  = detector.analyze_scene(frame)
    result = detector.classify_danger(scene)

    cv_detection = _build_detection_dict(
        camera_id, timestamp, result, scene,
        model_version="cv_yolo_mediapipe_v1",
    )
    return scene, result, cv_detection


# ────────────────────────────────────────────────────────────────
# Build final detection dict (shared by both paths)
# ────────────────────────────────────────────────────────────────

def _build_detection_dict(camera_id, timestamp, result, scene, model_version):
    event_type = result["event_type"]
    confidence = result["confidence"]
    details    = result.get("details", {})
    reason     = result.get("reason", "")

    detection = {
        "camera_id":     camera_id,
        "timestamp":     timestamp,
        "event_type":    event_type,
        "confidence":    round(confidence, 2),
        "audio_distress": False,
        "model_version": model_version,
        "cv_analysis": {
            "people_detected":   details.get("people_count", scene["num_people"]),
            "motion_intensity":  round(details.get("motion", scene["motion_intensity"]), 2),
            "detection_method":  "computer_vision",
            "orientations":      details.get("orientations", []),
        },
        "summary": _summary(event_type, confidence, reason),
    }

    if "down" in event_type or "collapse" in event_type or "fall" in event_type:
        detection["motionless_duration"] = max(
            int(details.get("elapsed_seconds", 0)), 1
        )

    if "orientation" in details:
        detection["cv_analysis"]["body_orientation"] = details["orientation"]
    if "torso_angle" in details:
        detection["cv_analysis"]["torso_angle"] = round(details["torso_angle"], 1)
    if "consecutive_frames" in details:
        detection["cv_analysis"]["consecutive_danger_frames"] = details["consecutive_frames"]

    return detection


# ────────────────────────────────────────────────────────────────
# Summary text
# ────────────────────────────────────────────────────────────────

_SUMMARIES = {
    "normal_activity":                      "Normal activity. No emergency indicators.",
    "person_sitting":                       "Person sitting normally. No emergency.",
    "person_standing":                      "Person standing normally. No emergency.",
    "person_walking":                       "Person walking. No emergency.",
    "person_exercising":                    "Person exercising. Non-emergency activity.",
    "person_bending":                       "Person bending. Non-emergency.",
    "calm_conversation":                    "People in calm conversation. No emergency.",
    "possible_fall":                        "Possible fall detected. Person's body position indicates a sudden collapse.",
    "medical_collapse":                     "Medical collapse detected. Person appears unresponsive. EMS recommended.",
    "person_collapsed":                     "Person has collapsed. Immediate EMS attention required.",
    "person_down":                          "Person down. Possible medical emergency.",
    "person_down_motionless":               "Person on floor without motion. Possible medical emergency — dispatch or monitor.",
    "person_unconscious":                   "Person appears unconscious. Immediate EMS required.",
    "medical_emergency":                    "Medical emergency detected. Immediate response required.",
    "seizure_suspected":                    "Seizure-like activity detected. EMS required.",
    "person_choking":                       "Possible choking detected. Immediate assistance needed.",
    "person_down_with_bystander_attention": "Person down with bystanders present. Possible medical emergency.",
    "collapse_with_bystander_distress":     "Person collapsed with distressed bystanders. Likely medical emergency.",
    "possible_fight":                       "Possible physical altercation. Elevated motion and contact detected.",
    "altercation":                          "Altercation detected. Physical conflict in progress.",
    "aggressive_behavior":                  "Aggressive behavior detected. Possible threat.",
    "distress_signal":                      "Distress signal detected. Person requesting assistance.",
    "help_seeking_behavior":                "Help-seeking behavior. Person may need assistance.",
    "crowd_disturbance":                    "Crowd disturbance. Multiple people in agitated state.",
    "weapon_visible":                       "Possible weapon visible. Police response recommended.",
    "fire_or_smoke":                        "Fire or smoke detected. Fire + EMS required.",
}


def _summary(event_type, confidence, reason=""):
    base = _SUMMARIES.get(event_type, f"Event detected: {event_type}.")
    qualifier = (
        "High confidence. " if confidence >= 0.88 else
        "Low confidence. "  if confidence < 0.65  else ""
    )
    suffix = f" ({reason})" if reason and reason not in base else ""
    return f"{qualifier}{base}{suffix}".strip()


# ── (Hour 7 keyword fusion replaced by Hour 8 fusion_engine.py) ──


# ────────────────────────────────────────────────────────────────
# Main inference entry point
# ────────────────────────────────────────────────────────────────

def run_inference(frame_path, camera_id, timestamp):
    """
    Full inference pipeline (Hour 8 — Fusion Engine).
    Returns detection dict ready for JSON output.
    """
    # Load frame
    frame = cv2.imread(frame_path)
    if frame is None:
        raise ValueError(f"Cannot read image: {frame_path}")

    # ── Step 1: Fast local CV (always) ───────────────────────────
    scene, cv_classify_result, cv_detection = run_local_cv(frame, camera_id, timestamp)

    # Build scene context for Gemini
    scene_context = {
        "camera_id":        camera_id,
        "timestamp":        timestamp,
        "num_people":       scene["num_people"] if scene else 0,
        "motion_intensity": scene["motion_intensity"] if scene else 0.0,
    }

    # ── Step 2: Gemini Vision (scene understanding) ──────────────
    gemini_key_set = bool(
        os.environ.get("OPENAI_API_KEY")
    )

    gemini_detection = None
    if _GEMINI_MODULE_AVAILABLE and gemini_key_set:
        print("cv_infer: running Gemini Vision analysis...", file=sys.stderr)
        gemini_detection = analyze_with_gemini(frame_path, scene_context)
        if gemini_detection is not None:
            print("cv_infer: Gemini analysis complete ✓", file=sys.stderr)
        else:
            print("cv_infer: Gemini returned None — will use CV-only fusion", file=sys.stderr)
    else:
        if not gemini_key_set:
            print("cv_infer: OPENAI_API_KEY not set — CV-only mode", file=sys.stderr)

    # ── Step 3: Hour 8 Fusion Engine ─────────────────────────────
    if _FUSION_AVAILABLE and cv_classify_result is not None and scene is not None:
        print("cv_infer: running Hour 8 fusion engine...", file=sys.stderr)
        fused = fusion_fuse(cv_classify_result, cv_detection, gemini_detection, scene)
        print(
            f"cv_infer: fusion complete — event={fused['event_type']} "
            f"class={fused['final_class']} conf={fused['confidence']:.2f}",
            file=sys.stderr,
        )

        # ── Step 4: Hour 12 Smoother ─────────────────────────────
        alert_allowed = True
        if _SMOOTHER_AVAILABLE:
            print("cv_infer: running Hour 12 smoother...", file=sys.stderr)
            fused, alert_allowed = smoother_smooth(fused)

        # ── Step 5: Hour 9 JSON Builder — structured terminal output
        if _JSON_BUILDER_AVAILABLE:
            clean_output = build_output(fused)
            print_detection(clean_output, alert_allowed=alert_allowed)
        return fused

    # ── Fallback: CV only (fusion module unavailable) ─────────────
    if cv_detection:
        print("cv_infer: fusion unavailable — returning raw CV result", file=sys.stderr)
        alert_allowed = True
        if _SMOOTHER_AVAILABLE:
            cv_detection, alert_allowed = smoother_smooth(cv_detection)
        if _JSON_BUILDER_AVAILABLE:
            clean_output = build_output(cv_detection)
            print_detection(clean_output, alert_allowed=alert_allowed)
        return cv_detection

    # Last-resort error response
    return {
        "camera_id":     camera_id,
        "timestamp":     timestamp,
        "event_type":    "normal_activity",
        "confidence":    0.5,
        "audio_distress": False,
        "model_version": "fallback_v1",
        "summary":       "CV pipeline unavailable — no inference performed.",
        "cv_analysis":   {"people_detected": 0, "motion_intensity": 0.0},
    }


# ────────────────────────────────────────────────────────────────
# CLI entry point
# ────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="IndyVerse Response — frame inference (Gemini Vision + CV fallback)"
    )
    parser.add_argument("--frame_path", required=True)
    parser.add_argument("--camera_id",  required=True)
    parser.add_argument("--timestamp",  required=True)

    try:
        args = parser.parse_args()
    except SystemExit:
        print(json.dumps({"error": "Invalid arguments"}), file=sys.stderr)
        sys.exit(1)

    if not args.frame_path or not os.path.exists(args.frame_path):
        err = {"error": f"frame_path not found: {args.frame_path}"}
        print(json.dumps(err))
        sys.exit(1)

    try:
        detection = run_inference(args.frame_path, args.camera_id, args.timestamp)
        # Only JSON goes to stdout — backend parses this
        print(json.dumps(detection, indent=2))
    except Exception as exc:
        print(json.dumps({"error": f"Inference failed: {exc}"}))
        sys.exit(1)


if __name__ == "__main__":
    main()

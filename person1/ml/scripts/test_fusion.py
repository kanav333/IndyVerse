#!/usr/bin/env python3
"""
IndyVerse Response — Hour 8 Fusion Engine Tests
================================================
Tests four scenarios WITHOUT requiring real images or API keys.
All CV and Gemini results are mocked to match what the real pipeline
would produce for each scenario.

Scenarios
---------
  1. FIGHT        — 2+ people, high motion, overlapping bboxes
  2. COLLAPSE     — 1 person, lying horizontal, low motion
  3. NORMAL       — 1 person standing, calm
  4. CROUCH       — 1 person crouching (bending down), low motion
                    → MUST be classified SAFE

Run:
    cd person1/ml
    python3 scripts/test_fusion.py
"""

import sys
import os
sys.path.insert(0, os.path.dirname(__file__))

from fusion_engine import fuse, print_fusion_result

PASS = "\033[32m✓ PASS\033[0m"
FAIL = "\033[31m✗ FAIL\033[0m"


# ─────────────────────────────────────────────────────────────────
# Mock factories — simulate what the real pipeline produces
# ─────────────────────────────────────────────────────────────────

def _mock_scene(num_people, motion_intensity):
    """Minimal scene dict matching CVDetector.analyze_scene() output."""
    people = [
        {"bbox": (50, 100, 200, 400), "confidence": 0.87,
         "bbox_aspect_ratio": 0.5, "bbox_bottom_fraction": 0.8,
         "bbox_top_fraction": 0.2, "bbox_height_fraction": 0.6}
    ] * num_people
    return {
        "num_people":       num_people,
        "people_detected":  people,
        "poses":            [],
        "motion_intensity": motion_intensity,
        "frame_size":       (1280, 720),
    }


def _mock_cv_classify(is_danger, event_type, confidence, reason, orientation="standing"):
    """Simulate CVDetector.classify_danger() raw output."""
    return {
        "is_danger":  is_danger,
        "event_type": event_type,
        "confidence": confidence,
        "reason":     reason,
        "details": {
            "motion":           0.0,
            "people_count":     1,
            "orientations":     [orientation],
        },
    }


def _mock_cv_detection(camera_id, timestamp, event_type, confidence):
    """Simulate the built cv_detection dict from _build_detection_dict()."""
    return {
        "camera_id":     camera_id,
        "timestamp":     timestamp,
        "event_type":    event_type,
        "confidence":    confidence,
        "audio_distress": False,
        "model_version": "cv_yolo_mediapipe_v1",
        "cv_analysis": {
            "people_detected":  1,
            "motion_intensity": 0.0,
            "detection_method": "computer_vision",
            "orientations":     [],
        },
        "summary": f"CV: {event_type}",
    }


def _mock_gemini(is_danger, event_type, confidence, scene_description, reason):
    """Simulate analyze_with_gemini() output."""
    return {
        "camera_id":     "test_cam",
        "timestamp":     "2026-03-28T00:00:00",
        "event_type":    event_type,
        "confidence":    confidence,
        "audio_distress": False,
        "model_version": "gemini-flash-latest-vision-v1",
        "severity":      "high" if confidence >= 0.80 else "medium" if confidence >= 0.55 else "low",
        "gemini_analysis": {
            "is_danger":             is_danger,
            "scene_description":     scene_description,
            "reason":                reason,
            "recommended_responder": "EMS + Police" if is_danger else "None",
            "detection_method":      "gemini_vision",
            "people_detected":       2 if "fight" in event_type else 1,
            "motion_intensity":      0.0,
        },
        "gemini_scene_text": f"{scene_description} {reason}".strip(),
        "keyword_labels":    [],
        "keyword_score":     0.0,
        "summary":           scene_description,
    }


# ─────────────────────────────────────────────────────────────────
# Test scenarios
# ─────────────────────────────────────────────────────────────────

def test_fight():
    """
    Two people with overlapping bboxes and high motion.
    Both CV and Gemini should flag danger.
    Expected: HIGH, event=possible_fight
    """
    scene  = _mock_scene(num_people=2, motion_intensity=52.0)
    cv_raw = _mock_cv_classify(
        is_danger=True,
        event_type="possible_fight",
        confidence=0.82,
        reason="People bounding boxes overlap with motion (motion=52.0)",
    )
    cv_det = _mock_cv_detection("test_cam", "2026-03-28T00:00:00",
                                "possible_fight", 0.82)
    gemini = _mock_gemini(
        is_danger=True,
        event_type="possible_fight",
        confidence=0.85,
        scene_description="Two people appear to be in a physical altercation.",
        reason='People pushing and shoving each other aggressively.',
    )

    result = fuse(cv_raw, cv_det, gemini, scene)
    print_fusion_result("FIGHT", result)

    checks = [
        ("is_danger == True",         result["is_danger"] is True),
        ("final_class == HIGH",        result["final_class"] == "HIGH"),
        ("event contains fight",       "fight" in result["event_type"]),
        ("confidence >= 0.75",         result["confidence"] >= 0.75),
        ("motion_score high (>=0.8)",  result["fusion_scores"]["motion_score"] >= 0.8),
    ]
    return _report("FIGHT", checks)


def test_collapse():
    """
    One person lying motionless on floor.
    Both CV and Gemini should flag danger.
    Expected: HIGH, event=medical_collapse
    """
    scene  = _mock_scene(num_people=1, motion_intensity=2.0)
    cv_raw = _mock_cv_classify(
        is_danger=True,
        event_type="medical_collapse",
        confidence=0.93,
        reason="Person bounding box is horizontal (w/h=1.85) — likely lying down",
        orientation="lying_down",
    )
    cv_det = _mock_cv_detection("test_cam", "2026-03-28T00:00:00",
                                "medical_collapse", 0.93)
    gemini = _mock_gemini(
        is_danger=True,
        event_type="medical_emergency",
        confidence=0.91,
        scene_description="A person is lying motionless on the floor.",
        reason="Individual appears unconscious and unresponsive on the ground.",
    )

    result = fuse(cv_raw, cv_det, gemini, scene)
    print_fusion_result("COLLAPSE", result)

    checks = [
        ("is_danger == True",          result["is_danger"] is True),
        ("final_class == HIGH",         result["final_class"] == "HIGH"),
        ("event is medical/collapse",  any(k in result["event_type"]
                                          for k in ("collapse", "medical", "down"))),
        ("confidence >= 0.85",          result["confidence"] >= 0.85),
        ("posture_score high (>=0.8)",  result["fusion_scores"]["posture_score"] >= 0.8),
    ]
    return _report("COLLAPSE", checks)


def test_normal():
    """
    One person standing, calm, no danger.
    Expected: SAFE, normal_activity
    """
    scene  = _mock_scene(num_people=1, motion_intensity=3.0)
    cv_raw = _mock_cv_classify(
        is_danger=False,
        event_type="normal_activity",
        confidence=0.92,
        reason="1 person(s) with normal posture (motion=3.0)",
        orientation="standing",
    )
    cv_det = _mock_cv_detection("test_cam", "2026-03-28T00:00:00",
                                "normal_activity", 0.92)
    gemini = _mock_gemini(
        is_danger=False,
        event_type="person_standing",
        confidence=0.88,
        scene_description="A person is standing calmly in the room.",
        reason="Individual is upright and relaxed. No signs of distress or danger.",
    )

    result = fuse(cv_raw, cv_det, gemini, scene)
    print_fusion_result("NORMAL", result)

    checks = [
        ("is_danger == False",          result["is_danger"] is False),
        ("final_class == SAFE",         result["final_class"] == "SAFE"),
        ("event is normal/standing",   any(k in result["event_type"]
                                          for k in ("normal", "standing", "walking"))),
        ("final_score < 0.38",         result["fusion_scores"]["final_score"] < 0.38),
    ]
    return _report("NORMAL", checks)


def test_crouch():
    """
    One person crouching / bending down (e.g. picking something up).
    CV: standing-to-crouching pose — safe.
    Gemini: exercising / crouching — safe.
    Expected: SAFE (critical — crouch must NOT be flagged as danger).
    """
    scene  = _mock_scene(num_people=1, motion_intensity=8.0)
    cv_raw = _mock_cv_classify(
        is_danger=False,
        event_type="normal_activity",
        confidence=0.88,
        reason="1 person with crouching/bending posture — motion=8.0, within normal range",
        orientation="crouching_or_sitting",
    )
    cv_det = _mock_cv_detection("test_cam", "2026-03-28T00:00:00",
                                "normal_activity", 0.88)
    gemini = _mock_gemini(
        is_danger=False,
        event_type="person_bending",
        confidence=0.86,
        scene_description="A person is crouching or bending down, possibly picking something up.",
        reason="Individual is in a crouched position but appears intentional and healthy. "
               "No signs of collapse or distress. Person is exercising or bending.",
    )

    result = fuse(cv_raw, cv_det, gemini, scene)
    print_fusion_result("CROUCH", result)

    checks = [
        ("is_danger == False  [CRITICAL]", result["is_danger"] is False),
        ("final_class == SAFE [CRITICAL]", result["final_class"] == "SAFE"),
        ("final_score < 0.38",             result["fusion_scores"]["final_score"] < 0.38),
        ("motion_score < 0.5",             result["fusion_scores"]["motion_score"] < 0.5),
        ("posture_score < 0.20",           result["fusion_scores"]["posture_score"] < 0.20),
        ("gemini_score == 0.0",            result["fusion_scores"]["gemini_score"] == 0.0),
    ]
    return _report("CROUCH", checks)


# ─────────────────────────────────────────────────────────────────
# Report helper
# ─────────────────────────────────────────────────────────────────

def _report(label, checks):
    all_passed = True
    print(f"\n  {label} assertions:")
    for desc, passed in checks:
        status = PASS if passed else FAIL
        print(f"    {status}  {desc}")
        if not passed:
            all_passed = False
    return all_passed


# ─────────────────────────────────────────────────────────────────
# Runner
# ─────────────────────────────────────────────────────────────────

def main():
    print("\n" + "="*60)
    print("  IndyVerse Response — Hour 8 Fusion Engine Test Suite")
    print("="*60)

    results = {
        "FIGHT":    test_fight(),
        "COLLAPSE": test_collapse(),
        "NORMAL":   test_normal(),
        "CROUCH":   test_crouch(),
    }

    print("\n" + "="*60)
    print("  SUMMARY")
    print("="*60)
    all_ok = True
    for scenario, passed in results.items():
        icon = PASS if passed else FAIL
        print(f"  {icon}  {scenario}")
        if not passed:
            all_ok = False

    print()
    if all_ok:
        print("  All scenarios passed. Fusion engine is working correctly.")
    else:
        print("  One or more scenarios FAILED. Review output above.")
        sys.exit(1)


if __name__ == "__main__":
    main()

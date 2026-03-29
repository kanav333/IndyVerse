"""
IndyVerse Response — Hour 8 Fusion Engine
==========================================
Merges OpenCV structural signals with Gemini semantic analysis into one
final verdict with a human-readable reason chain.

Two strategies run in parallel; their outputs are reconciled:

Strategy A — Weighted score:
    final_score = motion_score * 0.4 + posture_score * 0.3 + gemini_score * 0.3

Strategy B — Binary agreement:
    CV danger  AND  Gemini danger  →  HIGH
    exactly one says danger        →  MEDIUM
    neither                        →  SAFE / LOW

Thresholds (final_score):
    >= 0.65  →  HIGH    (definite emergency)
    >= 0.38  →  MEDIUM  (possible — monitor or dispatch)
    <  0.38  →  LOW / SAFE

The final class is the *stricter* of the two strategies so that:
  - both signals agreeing on DANGER → HIGH always
  - strong single signal → at minimum MEDIUM
  - crouch / normal standing → SAFE even if motion briefly spikes

Crouch safety guarantee
-----------------------
A person crouching has:
  motion_score  ≈ 0.0 – 0.2   (crouching is not violent motion)
  posture_score ≈ 0.0 – 0.12  (CV classifies as safe/normal)
  gemini_score  ≈ 0.0         (Gemini sees exercising / crouching)
  → final_score < 0.20  → SAFE
"""

import sys
from typing import Optional

# ── Safe event set (duplicated from cv_infer for independence) ────
_SAFE_EVENTS = {
    "normal_activity", "person_sitting", "person_standing",
    "person_walking", "person_exercising", "person_bending",
    "calm_conversation", "person_sleeping_bed", "crouching_safe",
}

# ── Event priority when both CV and Gemini report danger ─────────
_EVENT_PRIORITY = [
    "normal_activity",
    "person_down_motionless",
    "distress_signal",
    "help_seeking_behavior",
    "crowd_disturbance",
    "person_down",
    "person_down_with_bystander_attention",
    "collapse_with_bystander_distress",
    "possible_fall",
    "medical_collapse",
    "person_collapsed",
    "person_unconscious",
    "medical_emergency",
    "seizure_suspected",
    "person_choking",
    "possible_fight",
    "altercation",
    "weapon_visible",
]


def _event_priority(event_type: str) -> int:
    try:
        return _EVENT_PRIORITY.index(event_type)
    except ValueError:
        return 5  # unknown → medium priority


# ─────────────────────────────────────────────────────────────────
# Score helpers
# ─────────────────────────────────────────────────────────────────

def compute_motion_score(motion_intensity: float) -> float:
    """
    Normalize 0–100 optical-flow intensity → 0–1 danger score.

    Scale:
       0–5   → virtually 0   (still / calm)
       5–25  → 0.10–0.50     (some movement, not alarming alone)
       25–50 → 0.50–1.00     (high motion — fight or panic range)
       50+   → capped at 1.0
    """
    return round(min(max(motion_intensity, 0.0) / 50.0, 1.0), 3)


def compute_posture_score(cv_classify_result: dict) -> float:
    """
    Extract posture danger score from cv_detector.classify_danger() output.

    If CV says DANGER  → posture_score = cv confidence  (already a danger score)
    If CV says SAFE    → posture_score = 1 − cv_confidence  (inverted; safe events
                         typically have 0.88–0.95 confidence → posture_score ≈ 0.05–0.12)
    """
    is_danger  = cv_classify_result.get("is_danger", False)
    confidence = float(cv_classify_result.get("confidence", 0.5))

    if is_danger:
        return round(confidence, 3)
    else:
        return round(max(0.0, 1.0 - confidence), 3)


def compute_gemini_score(gemini_detection: Optional[dict]) -> float:
    """
    Extract Gemini's danger confidence as a 0–1 score.

    Returns 0.0 when:
      - Gemini is unavailable (None)
      - Gemini classified the scene as SAFE
    """
    if gemini_detection is None:
        return 0.0

    ga = gemini_detection.get("gemini_analysis", {})
    is_danger  = bool(ga.get("is_danger", False))
    confidence = float(gemini_detection.get("confidence", 0.0))

    return round(confidence if is_danger else 0.0, 3)


# ─────────────────────────────────────────────────────────────────
# Main fusion function
# ─────────────────────────────────────────────────────────────────

def fuse(
    cv_classify_result: dict,
    cv_detection: dict,
    gemini_detection: Optional[dict],
    scene: dict,
) -> dict:
    """
    Combine CV + Gemini signals into one final detection dict.

    Parameters
    ----------
    cv_classify_result : raw output from CVDetector.classify_danger()
    cv_detection       : built detection dict from _build_detection_dict()
    gemini_detection   : output from analyze_with_gemini(), or None
    scene              : output from CVDetector.analyze_scene()

    Returns
    -------
    Fused detection dict with:
      event, confidence, severity, final_class, reason (list),
      motion_score, posture_score, gemini_score, final_score,
      cv_analysis, gemini_analysis
    """
    motion_intensity = scene.get("motion_intensity", 0.0)
    num_people       = scene.get("num_people", 0)

    # ── Compute component scores ──────────────────────────────────
    motion_score  = compute_motion_score(motion_intensity)
    posture_score = compute_posture_score(cv_classify_result)
    gemini_score  = compute_gemini_score(gemini_detection)

    # Weighted final score
    final_score = round(
        motion_score  * 0.40 +
        posture_score * 0.30 +
        gemini_score  * 0.30,
        3,
    )

    # ── Binary agreement (Strategy B) ────────────────────────────
    cv_danger     = cv_classify_result.get("is_danger", False)
    gemini_danger = (
        gemini_detection is not None
        and bool(gemini_detection.get("gemini_analysis", {}).get("is_danger", False))
    )

    if cv_danger and gemini_danger:
        binary_class = "HIGH"
    elif cv_danger or gemini_danger:
        binary_class = "MEDIUM"
    else:
        binary_class = "SAFE"

    # ── Strategy A threshold class ────────────────────────────────
    if final_score >= 0.65:
        score_class = "HIGH"
    elif final_score >= 0.38:
        score_class = "MEDIUM"
    else:
        score_class = "SAFE"

    # ── Reconcile: take stricter of the two ──────────────────────
    _rank = {"SAFE": 0, "MEDIUM": 1, "HIGH": 2}
    final_class = binary_class if _rank[binary_class] >= _rank[score_class] else score_class

    # ── Severity / danger bool ────────────────────────────────────
    is_danger = final_class != "SAFE"
    severity  = final_class.lower() if final_class != "SAFE" else "low"
    if severity == "safe":
        severity = "low"

    # ── Confidence (blend weighted score with component peaks) ────
    if is_danger:
        # Take the max of the weighted score and any strong single signal
        peak_conf = max(final_score, posture_score, gemini_score)
        confidence = round(min(peak_conf, 0.99), 2)
    else:
        confidence = round(max(0.10, 1.0 - final_score), 2)

    # ── Event type ────────────────────────────────────────────────
    cv_event     = cv_classify_result.get("event_type", "normal_activity")
    gemini_event = (
        gemini_detection.get("event_type", "normal_activity")
        if gemini_detection else "normal_activity"
    )

    if cv_danger and gemini_danger:
        # Both flagged danger → pick higher-priority event
        final_event = (
            cv_event
            if _event_priority(cv_event) >= _event_priority(gemini_event)
            else gemini_event
        )
    elif cv_danger:
        final_event = cv_event
    elif gemini_danger:
        final_event = gemini_event
    else:
        final_event = "normal_activity"

    # ── Build reason chain ────────────────────────────────────────
    reasons = _build_reasons(
        motion_intensity, motion_score,
        num_people,
        cv_classify_result, posture_score,
        gemini_detection, gemini_score,
        final_score, final_class,
    )

    # ── Log to stderr (never stdout — backend parses stdout JSON) ─
    print(
        f"fusion_engine: motion={motion_score:.2f} posture={posture_score:.2f} "
        f"gemini={gemini_score:.2f} → score={final_score:.3f} "
        f"binary={binary_class} score_class={score_class} final={final_class}",
        file=sys.stderr,
    )

    # ── Assemble fused detection dict ─────────────────────────────
    fused = dict(cv_detection)
    fused.update({
        "event_type":   final_event,
        "confidence":   confidence,
        "severity":     severity,
        "is_danger":    is_danger,
        "final_class":  final_class,
        "model_version": "fusion_v3_hour8",

        # Score breakdown (shown in dashboard / logs)
        "fusion_scores": {
            "motion_score":  motion_score,
            "posture_score": posture_score,
            "gemini_score":  gemini_score,
            "final_score":   final_score,
            "strategy_a":    score_class,
            "strategy_b":    binary_class,
            "final_class":   final_class,
        },

        # Human-readable reason chain
        "reason_chain": reasons,

        # Readable summary for dashboard
        "summary": _format_summary(final_event, confidence, final_class, reasons),
    })

    # Attach Gemini analysis block when available
    if gemini_detection:
        fused["gemini_analysis"]   = gemini_detection.get("gemini_analysis", {})
        fused["gemini_scene_text"] = gemini_detection.get("gemini_scene_text", "")
        fused["keyword_labels"]    = gemini_detection.get("keyword_labels", [])
        fused["keyword_score"]     = gemini_detection.get("keyword_score", 0.0)

    return fused


# ─────────────────────────────────────────────────────────────────
# Reason chain builder
# ─────────────────────────────────────────────────────────────────

def _build_reasons(
    motion_intensity, motion_score,
    num_people,
    cv_result, posture_score,
    gemini_detection, gemini_score,
    final_score, final_class,
) -> list:
    """Return ordered list of reason strings for the final verdict."""
    reasons = []

    # Motion
    if motion_score >= 0.6:
        reasons.append(f"high motion detected (motion={motion_intensity:.1f}/100, score={motion_score:.2f})")
    elif motion_score >= 0.3:
        reasons.append(f"moderate motion (motion={motion_intensity:.1f}/100)")
    else:
        reasons.append(f"low motion (motion={motion_intensity:.1f}/100)")

    # People count
    if num_people == 0:
        reasons.append("no person detected in frame")
    elif num_people == 1:
        reasons.append("1 person detected")
    else:
        reasons.append(f"{num_people} people detected")

    # CV posture signal
    cv_reason = cv_result.get("reason", "")
    cv_event  = cv_result.get("event_type", "")
    if cv_result.get("is_danger"):
        reasons.append(f"CV: {cv_reason or cv_event} (posture_score={posture_score:.2f})")
    else:
        reasons.append(f"CV: normal posture / safe scene (posture_score={posture_score:.2f})")

    # Gemini semantic signal
    if gemini_detection is not None:
        ga = gemini_detection.get("gemini_analysis", {})
        scene_desc = ga.get("scene_description", "")
        gem_reason = ga.get("reason", "")
        gem_text   = (scene_desc or gem_reason or "").strip()
        if gem_text:
            short_text = gem_text[:120] + ("…" if len(gem_text) > 120 else "")
            reasons.append(f'Gemini: "{short_text}" (gemini_score={gemini_score:.2f})')
        else:
            reasons.append(f"Gemini: no description (gemini_score={gemini_score:.2f})")
    else:
        reasons.append("Gemini: unavailable — CV-only mode")

    # Final verdict line
    reasons.append(
        f"→ final_score={final_score:.3f}  class={final_class}"
    )

    return reasons


def _format_summary(event_type, confidence, final_class, reasons) -> str:
    header = f"[{final_class}] {event_type.replace('_', ' ').title()} — confidence {confidence:.0%}"
    body   = "\n".join(f"  • {r}" for r in reasons)
    return f"{header}\n{body}"


# ─────────────────────────────────────────────────────────────────
# Quick print helper (used by test_fusion.py)
# ─────────────────────────────────────────────────────────────────

def print_fusion_result(label: str, result: dict):
    """Pretty-print a fused detection result for test / debug output."""
    fs = result.get("fusion_scores", {})
    print(f"\n{'='*60}")
    print(f"  SCENARIO : {label}")
    print(f"  event    : {result['event_type']}")
    print(f"  confidence: {result['confidence']:.2f}")
    print(f"  class    : {result['final_class']}")
    print(f"  severity : {result['severity']}")
    print(f"  scores   : motion={fs.get('motion_score',0):.2f}  "
          f"posture={fs.get('posture_score',0):.2f}  "
          f"gemini={fs.get('gemini_score',0):.2f}  "
          f"→ final={fs.get('final_score',0):.3f}")
    print(f"  reason:")
    for r in result.get("reason_chain", []):
        print(f"    - {r}")
    print(f"{'='*60}")

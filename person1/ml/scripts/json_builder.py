"""
IndyVerse Response — Hour 9 JSON Builder
=========================================
Formats the fused detection dict produced by fusion_engine.py into the
clean, flat Hour 9 output contract consumed by the backend and logged to
the terminal.

Output contract:
{
  "camera_id":      "iphone_cam_1",
  "timestamp":      "2026-03-28T20:51:41.242Z",
  "event_type":     "possible_fight",
  "confidence":     0.82,
  "severity":       "high",
  "motion_score":   0.77,
  "gemini_summary": "Two individuals appear to be in a physical altercation.",
  "reason":         "rapid motion + Gemini detected conflict"
}

Usage:
    from json_builder import build_output, print_detection

    clean = build_output(fused_detection)   # returns dict
    print_detection(clean)                  # pretty-prints to stderr for terminal
"""

import json
import sys
from datetime import datetime, timezone
from typing import Optional


# ─────────────────────────────────────────────────────────────────
# Public API
# ─────────────────────────────────────────────────────────────────

def build_output(fused: dict) -> dict:
    """
    Distil a full fusion_engine output dict into the Hour 9 output contract.

    Parameters
    ----------
    fused : dict
        Full fused detection dict produced by fusion_engine.fuse() or
        cv_infer.run_inference().

    Returns
    -------
    dict matching the Hour 9 contract.
    """
    # ── Core identity fields ──────────────────────────────────────
    camera_id  = fused.get("camera_id", "unknown")
    timestamp  = fused.get("timestamp") or _utc_now()
    event_type = fused.get("event_type", "normal_activity")
    confidence = round(float(fused.get("confidence", 0.0)), 2)
    severity   = fused.get("severity", "low")

    # ── Motion score ─────────────────────────────────────────────
    # Prefer fusion_scores.motion_score; fall back to cv_analysis
    fusion_scores = fused.get("fusion_scores", {})
    motion_score  = fusion_scores.get("motion_score")
    if motion_score is None:
        cv = fused.get("cv_analysis", {})
        raw_intensity = cv.get("motion_intensity", 0.0)
        motion_score = round(min(float(raw_intensity) / 50.0, 1.0), 3)
    else:
        motion_score = round(float(motion_score), 3)

    # ── Gemini summary ────────────────────────────────────────────
    gemini_summary = _extract_gemini_summary(fused)

    # ── Reason (short, human-readable) ───────────────────────────
    reason = _build_reason(fused, event_type, motion_score)

    # ── Smoother passthrough ──────────────────────────────────────
    raw_confidence = round(float(fused.get("raw_confidence", confidence)), 2)
    smoother_meta  = fused.get("smoother")

    out = {
        "camera_id":      camera_id,
        "timestamp":      timestamp,
        "event_type":     event_type,
        "confidence":     confidence,
        "severity":       severity,
        "motion_score":   motion_score,
        "gemini_summary": gemini_summary,
        "reason":         reason,
    }

    if raw_confidence != confidence:
        out["raw_confidence"] = raw_confidence
    if smoother_meta:
        out["smoother"] = smoother_meta

    return out


def print_detection(output: dict, *, label: str = "DETECTION", alert_allowed: bool = True) -> None:
    """
    Pretty-print the Hour 12 detection result to stderr.

    Parameters
    ----------
    output        : dict  - Hour 9/12 contract dict (from build_output)
    label         : str   - optional header label
    alert_allowed : bool  - from smoother; controls the alert badge shown
    """
    R   = "\x1b[31m";  G   = "\x1b[32m";  Y   = "\x1b[33m"
    C   = "\x1b[36m";  DIM = "\x1b[2m";   BO  = "\x1b[1m"
    RS  = "\x1b[0m";   BGR = "\x1b[41m";  BGG = "\x1b[42m"
    BGY = "\x1b[43m"

    WIDE = "=" * 68
    THIN = "-" * 68

    severity  = output.get("severity", "low").upper()
    event     = output.get("event_type", "unknown")
    conf      = output.get("confidence", 0.0)
    raw_conf  = output.get("raw_confidence", conf)
    motion    = output.get("motion_score", 0.0)
    cam       = output.get("camera_id", "?")
    ts        = output.get("timestamp", "")
    summary   = output.get("gemini_summary", "")
    reason    = output.get("reason", "")

    is_danger = severity in ("HIGH", "MEDIUM")

    if not alert_allowed:
        badge = f"{BGY}{BO}  [SUPPRESSED]  {RS}"
        bc    = Y
    elif not is_danger:
        badge = f"{BGG}{BO}  [SAFE]  {RS}"
        bc    = G
    elif severity == "HIGH":
        badge = f"{BGR}{BO}  [DANGER HIGH]  {RS}"
        bc    = R
    else:
        badge = f"{BGY}{BO}  [DANGER MEDIUM]  {RS}"
        bc    = Y

    print(f"\n{bc}{BO}{WIDE}{RS}", file=sys.stderr)
    print(f"  {badge}  {BO}{event.upper()}{RS}", file=sys.stderr)
    print(f"{bc}{THIN}{RS}", file=sys.stderr)

    bar      = _conf_bar(conf)
    raw_note = f"  {DIM}(raw {raw_conf:.2f}){RS}" if abs(raw_conf - conf) > 0.005 else ""
    conf_col = R if is_danger and alert_allowed else (Y if is_danger else G)

    print(f"  {DIM}camera    {RS}: {cam}", file=sys.stderr)
    print(f"  {DIM}timestamp {RS}: {ts}", file=sys.stderr)
    print(f"  {DIM}confidence{RS}: {conf_col}{BO}{round(conf * 100):3d}%{RS} {bar}{raw_note}", file=sys.stderr)
    motion_col = R if motion >= 0.5 else (Y if motion >= 0.2 else G)
    print(f"  {DIM}motion    {RS}: {motion_col}{motion:.3f}{RS}", file=sys.stderr)

    smoother = output.get("smoother") or {}
    if smoother:
        wsize  = smoother.get("window_size", "?")
        df     = smoother.get("danger_frames", "?")
        cdleft = smoother.get("cooldown_remaining_s", 0.0)
        fcount = smoother.get("frame_count", "?")
        s_rsn  = smoother.get("suppressed_reason") or "ok"
        vote_c = G if smoother.get("danger_majority") else DIM
        print(
            f"  {DIM}smoother  {RS}: frame#{fcount}  window {wsize}f  "
            f"{vote_c}vote {df}/{wsize}{RS}  cd {cdleft:.0f}s  {DIM}{s_rsn}{RS}",
            file=sys.stderr,
        )

    if reason:
        short = reason[:100] + ("..." if len(reason) > 100 else "")
        print(f"  {DIM}reason    {RS}: {C}{DIM}{short}{RS}", file=sys.stderr)

    if summary:
        wrapped = _wrap(summary, width=58, indent="              ")
        print(f"  {DIM}gemini    {RS}: {C}{wrapped}{RS}", file=sys.stderr)

    if not alert_allowed:
        print(f"  {Y}{DIM}[alert suppressed - not dispatched]{RS}", file=sys.stderr)
    elif is_danger:
        print(f"  {R}{BO}[dispatched to dashboard]{RS}", file=sys.stderr)

    print(f"{bc}{BO}{WIDE}{RS}\n", file=sys.stderr)


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()

def _conf_bar(conf: float, width: int = 12) -> str:
    """Return a simple ASCII bar representing confidence 0-1."""
    filled = round(conf * width)
    bar    = "\u2588" * filled + "\u2591" * (width - filled)
    return f"[{bar}]"



def _extract_gemini_summary(fused: dict) -> str:
    """
    Pull the most useful Gemini text from the fused dict.

    Priority:
      1. gemini_analysis.scene_description + reason  (richest)
      2. gemini_scene_text                           (combined text already built)
      3. fused["summary"]                            (formatted multi-line summary)
      4. empty string                                (Gemini unavailable)
    """
    ga = fused.get("gemini_analysis", {})
    scene_desc = ga.get("scene_description", "").strip()
    gem_reason = ga.get("reason", "").strip()

    if scene_desc or gem_reason:
        parts = [p for p in [scene_desc, gem_reason] if p]
        return " — ".join(parts)[:280]

    # Fallback: pre-concatenated text from gemini_analyzer
    scene_text = fused.get("gemini_scene_text", "").strip()
    if scene_text:
        return scene_text[:280]

    # Last fallback: first line of the formatted summary (strip score breakdown)
    summary = fused.get("summary", "").strip()
    if summary:
        return summary.split("\n")[0][:280]

    return ""


def _build_reason(fused: dict, event_type: str, motion_score: float) -> str:
    """
    Construct a concise, operator-readable reason string.

    Uses the reason_chain list when available; otherwise synthesises
    a fallback from the available numeric scores.
    """
    chain = fused.get("reason_chain", [])
    if chain:
        # Use the first 2 informative lines (skip generic "→ final_score" lines)
        useful = [r for r in chain if not r.startswith("→")][:2]
        if useful:
            return " + ".join(useful)

    # Synthesise from scores when reason chain is absent
    parts = []
    if motion_score >= 0.50:
        parts.append("rapid motion")
    elif motion_score >= 0.20:
        parts.append("moderate motion")
    else:
        parts.append("low motion")

    ga = fused.get("gemini_analysis", {})
    if ga.get("is_danger"):
        gem_event = fused.get("event_type", "")
        parts.append(f"Gemini detected {gem_event.replace('_', ' ')}")
    elif fused.get("is_danger"):
        parts.append("CV danger flag")

    return " + ".join(parts) if parts else "no significant signals"


def _wrap(text: str, width: int = 60, indent: str = "  ") -> str:
    """Wrap text at word boundaries for clean terminal output."""
    if len(text) <= width:
        return text
    words = text.split()
    lines, current = [], []
    length = 0
    for word in words:
        if length + len(word) + 1 > width and current:
            lines.append(" ".join(current))
            current, length = [word], len(word)
        else:
            current.append(word)
            length += len(word) + 1
    if current:
        lines.append(" ".join(current))
    return f"\n{indent}".join(lines)


# ─────────────────────────────────────────────────────────────────
# Standalone CLI — test with a real saved frame output JSON
# ─────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(
        description="Hour 9 JSON builder — read a saved detection JSON and re-format it."
    )
    parser.add_argument(
        "--input", "-i",
        help="Path to a saved fused detection JSON file (optional — uses demo data if omitted)",
    )
    args = parser.parse_args()

    if args.input:
        with open(args.input) as fh:
            fused_demo = json.load(fh)
    else:
        # ── Built-in demo payload for quick smoke-test ────────────
        fused_demo = {
            "camera_id":   "iphone_cam_1",
            "timestamp":   "2026-03-28T20:51:41.242Z",
            "event_type":  "possible_fight",
            "confidence":  0.82,
            "severity":    "high",
            "is_danger":   True,
            "final_class": "HIGH",
            "fusion_scores": {
                "motion_score":  0.77,
                "posture_score": 0.85,
                "gemini_score":  0.80,
                "final_score":   0.807,
                "strategy_a":    "HIGH",
                "strategy_b":    "HIGH",
                "final_class":   "HIGH",
            },
            "reason_chain": [
                "high motion detected (motion=38.5/100, score=0.77)",
                "2 people detected",
                "CV: physical contact / altercation posture (posture_score=0.85)",
                'Gemini: "Two individuals are in a physical altercation, one appears to be striking the other." (gemini_score=0.80)',
                "→ final_score=0.807  class=HIGH",
            ],
            "gemini_analysis": {
                "is_danger":         True,
                "scene_description": "Two individuals in a narrow corridor.",
                "reason":            "One person is striking the other; aggressive physical contact visible.",
                "recommended_responder": "EMS + Police",
            },
        }

    output = build_output(fused_demo)

    # Print clean JSON to stdout (as the backend would receive it)
    print(json.dumps(output, indent=2))

    # Print formatted block to stderr (as it appears in the terminal)
    print_detection(output)

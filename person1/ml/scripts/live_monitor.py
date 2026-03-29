#!/usr/bin/env python3
"""
IndyVerse Response — Hour 10 Live Monitor
==========================================
Watches outputs/predictions/ for new detection JSON files and prints
a real-time SAFE / DANGER verdict to the terminal.

Run in a separate terminal while the backend + mobile camera are live:

    python3 live_monitor.py

Press Ctrl+C to stop.
"""

import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path

# ── Paths ─────────────────────────────────────────────────────────────────────
SCRIPT_DIR   = Path(__file__).parent
PREDICTIONS  = SCRIPT_DIR.parent.parent / "outputs" / "predictions"
PREDICTIONS.mkdir(parents=True, exist_ok=True)

# ── ANSI colours ──────────────────────────────────────────────────────────────
R   = "\x1b[31m"     # red
G   = "\x1b[32m"     # green
Y   = "\x1b[33m"     # yellow
B   = "\x1b[34m"     # blue
C   = "\x1b[36m"     # cyan
W   = "\x1b[37m"     # white
DIM = "\x1b[2m"
BO  = "\x1b[1m"
RS  = "\x1b[0m"
BGG = "\x1b[42m"     # bg green
BGR = "\x1b[41m"     # bg red
BGY = "\x1b[43m"     # bg yellow

LINE  = "─" * 68
DLINE = "═" * 68

# ── Safe event types ──────────────────────────────────────────────────────────
SAFE_TYPES = {
    "normal_activity", "non_emergency_downward_motion",
    "person_sitting", "person_standing", "person_walking",
    "person_exercising", "person_bending", "calm_conversation",
    "person_sleeping_bed",
}

# ── Scenario label hints ──────────────────────────────────────────────────────
SCENARIO_HINTS = {
    "normal_activity":    "→ normal standing / idle",
    "person_standing":    "→ normal standing",
    "person_walking":     "→ walking",
    "person_bending":     "→ crouching / bending",
    "person_sitting":     "→ crouching / sitting",
    "crouching":          "→ crouching",
    "non_emergency_downward_motion": "→ crouching / bending (non-emergency)",
    "possible_fall":      "→ COLLAPSE / FALL ⚠️",
    "medical_collapse":   "→ MEDICAL COLLAPSE 🚨",
    "person_down":        "→ PERSON DOWN 🚨",
    "person_down_motionless": "→ MOTIONLESS / DOWN 🚨",
    "possible_fight":     "→ PUSHING / ALTERCATION 🚨",
    "crowd_disturbance":  "→ CROWD DISTURBANCE 🚨",
    "help_seeking_behavior": "→ DISTRESS 🚨",
    "collapse_with_bystander_distress": "→ COLLAPSE 🚨",
    "person_down_with_bystander_attention": "→ PERSON DOWN 🚨",
}

# ── Stats counters ────────────────────────────────────────────────────────────
stats = {"total": 0, "safe": 0, "danger": 0, "errors": 0}


def _conf_bar(conf: float, width: int = 14) -> str:
    filled = round(conf * width)
    return "[" + "\u2588" * filled + "\u2591" * (width - filled) + "]"


def render_verdict(data: dict, filepath: str):
    """Pretty-print a single detection JSON with Hour 12 smoother info."""
    event      = data.get("event_type", "unknown")
    confidence = data.get("confidence", 0.0)
    raw_conf   = data.get("raw_confidence", confidence)
    severity   = data.get("severity", "low")
    motion     = data.get("cv_analysis", {}).get("motion_intensity", 0.0)
    people     = data.get("cv_analysis", {}).get("people_detected", "?")
    timestamp  = data.get("timestamp", "")
    summary    = data.get("summary", "")
    gemini_sum = data.get("gemini_summary", "")
    reason     = data.get("reason", "")
    camera     = data.get("camera_id", "?")
    model      = data.get("model_version", "")

    smoother   = data.get("smoother", {})
    alert_ok   = smoother.get("alert_allowed", True)
    sup_reason = smoother.get("suppressed_reason")
    wsize      = smoother.get("window_size", "?")
    df         = smoother.get("danger_frames", "?")
    cd_left    = smoother.get("cooldown_remaining_s", 0.0)
    fcount     = smoother.get("frame_count", "?")

    is_safe = event in SAFE_TYPES
    hint    = SCENARIO_HINTS.get(event, "")

    stats["total"] += 1
    if not alert_ok and not is_safe:
        stats["suppressed"] += 1
    elif is_safe:
        stats["safe"] += 1
    else:
        stats["danger"] += 1

    now = datetime.now().strftime("%H:%M:%S")

    if not alert_ok and not is_safe:
        print(f"\n{BO}{BGY}  [SUPPRESSED]  {RS}  {Y}{BO}{event.upper()}{RS}  {DIM}{hint}{RS}")
    elif is_safe:
        print(f"\n{BO}{BGG}  [SAFE]  {RS}  {G}{BO}{event}{RS}  {DIM}{hint}{RS}")
    elif severity == "high":
        print(f"\n{BO}{BGR}  [DANGER HIGH]  {RS}  {R}{BO}{event.upper()}{RS}  {DIM}{hint}{RS}")
    else:
        print(f"\n{BO}{BGY}  [DANGER MEDIUM]  {RS}  {Y}{BO}{event.upper()}{RS}  {DIM}{hint}{RS}")

    print(f"  {DIM}{'time':12}{RS}  {now}  |  cam: {camera}  |  frame #{fcount}")

    bar      = _conf_bar(confidence)
    conf_col = R if not is_safe and alert_ok else (Y if not is_safe else G)
    raw_note = f"  {DIM}(raw {raw_conf:.2f}){RS}" if abs(raw_conf - confidence) > 0.005 else ""
    print(f"  {DIM}{'confidence':12}{RS}  {conf_col}{BO}{round(confidence * 100):3d}%{RS} "
          f"{bar}{raw_note}")

    motion_col = R if motion > 60 else (Y if motion > 20 else G)
    print(f"  {DIM}{'motion':12}{RS}  {motion_col}{motion:.1f}/100{RS}  |  people: {people}")

    if severity and severity not in ("low", ""):
        sc = BGR if severity == "high" else BGY
        print(f"  {DIM}{'severity':12}{RS}  {sc}{BO} {severity.upper()} {RS}")

    if smoother:
        vote_col = G if smoother.get("danger_majority") else DIM
        cd_str   = f"  cd {cd_left:.0f}s" if cd_left > 0 else "  cd clear"
        sup_str  = f"  {Y}-> {sup_reason}{RS}" if sup_reason else ""
        print(f"  {DIM}{'smoother':12}{RS}  "
              f"window {wsize}f  "
              f"{vote_col}vote {df}/{wsize}{RS}"
              f"{DIM}{cd_str}{RS}"
              f"{sup_str}")

    responder = data.get("recommended_responder") or data.get("gemini_analysis", {}).get("recommended_responder")
    if responder and responder not in ("None", "none", "Monitor Only"):
        print(f"  {DIM}{'responder':12}{RS}  {R}{BO}> {responder}{RS}")

    if model:
        print(f"  {DIM}{'engine':12}{RS}  {DIM}{model}{RS}")

    display_text = gemini_sum or summary or reason
    if display_text:
        truncated = display_text[:145]
        print(f"  {DIM}{'detail':12}{RS}  {C}{DIM}{truncated}{RS}")

    total    = stats["total"]
    n_safe   = stats["safe"]
    n_danger = stats["danger"]
    n_sup    = stats["suppressed"]
    pct_s    = round(100 * n_safe   / total) if total else 0
    pct_d    = round(100 * n_danger / total) if total else 0
    pct_sup  = round(100 * n_sup    / total) if total else 0
    print(f"  {DIM}{LINE[:66]}{RS}")
    print(f"  {DIM}#{total:4d}{RS}  "
          f"{G}[SAFE] {n_safe} ({pct_s}%){RS}  "
          f"{R}[ALERT] {n_danger} ({pct_d}%){RS}  "
          f"{Y}[SUPR] {n_sup} ({pct_sup}%){RS}")

    if not is_safe and alert_ok:
        print(f"{R}{DLINE}{RS}")
    elif not is_safe and not alert_ok:
        print(f"{Y}{LINE}{RS}")
    else:
        print(f"{DIM}{LINE}{RS}")


def watch():
    """Poll predictions/ for new JSON files and render each one."""
    seen = set(os.listdir(PREDICTIONS))

    print(f"\n{C}{BO}{'=' * 68}{RS}")
    print(f"{C}{BO}  IndyVerse Response - LIVE MONITOR  (Hour 12 Final Demo){RS}")
    print(f"{C}{BO}{'=' * 68}{RS}")
    print(f"  {DIM}Watching  : {PREDICTIONS}{RS}")
    print(f"  {DIM}Smoother  : 4-frame avg  |  min conf 0.55  |  cooldown 25s{RS}")
    print(f"  {DIM}Safe      : standing, crouching, walking{RS}")
    print(f"  {DIM}Danger    : fall, collapse, altercation{RS}")
    print(f"  {DIM}Press Ctrl+C to stop.{RS}\n")

    while True:
        try:
            current = set(os.listdir(PREDICTIONS))
            new_files = sorted(current - seen)

            for fname in new_files:
                if not fname.endswith(".json"):
                    seen.add(fname)
                    continue
                fpath = PREDICTIONS / fname
                try:
                    with open(fpath) as fh:
                        data = json.load(fh)
                    render_verdict(data, str(fpath))
                except json.JSONDecodeError:
                    stats["errors"] += 1
                    print(f"{Y}  [!] Could not parse {fname}{RS}")
                except Exception as e:
                    stats["errors"] += 1
                    print(f"{Y}  [!] Error reading {fname}: {e}{RS}")
                seen.add(fname)

            time.sleep(0.4)

        except KeyboardInterrupt:
            total    = stats["total"]
            n_safe   = stats["safe"]
            n_danger = stats["danger"]
            n_sup    = stats["suppressed"]
            print(f"\n\n{C}{BO}{'=' * 68}{RS}")
            print(f"{C}{BO}  IndyVerse Response - Session Summary{RS}")
            print(f"{C}{'-' * 68}{RS}")
            print(f"  Total frames processed : {BO}{total}{RS}")
            print(f"  {G}SAFE       : {n_safe}{RS}")
            print(f"  {R}ALERTS     : {n_danger}{RS}")
            print(f"  {Y}SUPPRESSED : {n_sup}{RS}")
            if stats["errors"]:
                print(f"  {Y}Errors     : {stats['errors']}{RS}")
            if total:
                print(f"\n  SAFE rate        : {round(100 * n_safe   / total)}%")
                print(f"  ALERT rate       : {round(100 * n_danger / total)}%")
                print(f"  SUPPRESSION rate : {round(100 * n_sup    / total)}%")
            print(f"{C}{BO}{'=' * 68}{RS}\n")
            import sys as _sys; _sys.exit(0)


if __name__ == "__main__":
    watch()

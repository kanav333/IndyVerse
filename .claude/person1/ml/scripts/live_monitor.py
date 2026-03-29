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


def severity_color(sev):
    if sev == "high":   return BGR + BO
    if sev == "medium": return BGY + BO
    return BGG + BO


def render_verdict(data: dict, filepath: str):
    """Pretty-print a single detection JSON."""
    event      = data.get("event_type", "unknown")
    confidence = data.get("confidence", 0.0)
    severity   = data.get("severity", "low")
    motion     = data.get("cv_analysis", {}).get("motion_intensity", 0.0)
    people     = data.get("cv_analysis", {}).get("people_detected", "?")
    timestamp  = data.get("timestamp", "")
    summary    = data.get("summary", "")
    gemini_sum = data.get("gemini_summary", "")
    reason     = data.get("reason", "")
    camera     = data.get("camera_id", "?")
    model      = data.get("model_version", "")

    is_safe    = event in SAFE_TYPES
    hint       = SCENARIO_HINTS.get(event, "")

    stats["total"] += 1
    if is_safe:
        stats["safe"] += 1
    else:
        stats["danger"] += 1

    now = datetime.now().strftime("%H:%M:%S")

    if is_safe:
        print(f"\n{BO}{BGG}  ✅  SAFE  {RS}  {G}{BO}{event}{RS}  {DIM}{hint}{RS}")
    else:
        print(f"\n{BO}{BGR}  🚨  DANGER  {RS}  {R}{BO}{event.upper()}{RS}  {DIM}{hint}{RS}")

    print(f"  {DIM}{'time':12}{RS}  {now}  |  cam: {camera}")
    print(f"  {DIM}{'confidence':12}{RS}  {BO}{round(confidence * 100)}%{RS}  "
          f"|  motion: {_motion_color(motion)}{motion:.1f}{RS}  "
          f"|  people: {people}")

    if severity and severity != "low":
        sc = BGR if severity == "high" else BGY
        print(f"  {DIM}{'severity':12}{RS}  {sc}{BO} {severity.upper()} {RS}")

    responder = data.get("recommended_responder") or data.get("gemini_analysis", {}).get("recommended_responder")
    if responder and responder not in ("None", "none", "Monitor Only"):
        print(f"  {DIM}{'responder':12}{RS}  {R}{BO}▶  {responder}{RS}")

    if model:
        print(f"  {DIM}{'engine':12}{RS}  {DIM}{model}{RS}")

    display_text = gemini_sum or summary or reason
    if display_text:
        truncated = display_text[:140]
        print(f"  {DIM}{'detail':12}{RS}  {C}{DIM}{truncated}{RS}")

    # Scoreboard
    total = stats["total"]
    pct_safe   = round(100 * stats["safe"]   / total) if total else 0
    pct_danger = round(100 * stats["danger"] / total) if total else 0
    print(f"  {DIM}{LINE[:66]}{RS}")
    print(f"  {DIM}Frames: {total}  |  "
          f"{G}SAFE {stats['safe']} ({pct_safe}%){RS}{DIM}  |  "
          f"{R}DANGER {stats['danger']} ({pct_danger}%){RS}")

    if not is_safe:
        print(f"{R}{DLINE}{RS}")
    else:
        print(f"{DIM}{LINE}{RS}")


def _motion_color(val):
    if val > 60: return R
    if val > 20: return Y
    return G


def watch():
    """Poll predictions/ for new JSON files and render each one."""
    seen = set(os.listdir(PREDICTIONS))

    print(f"\n{C}{BO}{'═' * 68}{RS}")
    print(f"{C}{BO}  IndyVerse Response — Hour 10 Live Monitor{RS}")
    print(f"{C}{BO}  Watching: {PREDICTIONS}{RS}")
    print(f"{C}{BO}{'═' * 68}{RS}")
    print(f"  {DIM}Scenarios → SAFE: standing, crouching, walking{RS}")
    print(f"  {DIM}           DANGER: pushing, collapse{RS}")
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
                    print(f"{Y}  ⚠  Could not parse {fname}{RS}")
                except Exception as e:
                    stats["errors"] += 1
                    print(f"{Y}  ⚠  Error reading {fname}: {e}{RS}")
                seen.add(fname)

            time.sleep(0.4)

        except KeyboardInterrupt:
            print(f"\n\n{C}{BO}{'═' * 68}{RS}")
            print(f"{C}{BO}  Session Summary{RS}")
            print(f"{C}{'─' * 68}{RS}")
            total = stats["total"]
            print(f"  Total frames processed : {BO}{total}{RS}")
            print(f"  {G}SAFE   : {stats['safe']}{RS}")
            print(f"  {R}DANGER : {stats['danger']}{RS}")
            if stats["errors"]:
                print(f"  {Y}Errors : {stats['errors']}{RS}")
            if total:
                print(f"\n  SAFE rate   : {round(100 * stats['safe']   / total)}%")
                print(f"  DANGER rate : {round(100 * stats['danger'] / total)}%")
            print(f"{C}{BO}{'═' * 68}{RS}\n")
            sys.exit(0)


if __name__ == "__main__":
    watch()

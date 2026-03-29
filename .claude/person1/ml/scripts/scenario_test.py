#!/usr/bin/env python3
"""
IndyVerse Response — Hour 10 Scenario Test Runner
==================================================
Tests the full CV + Gemini + Fusion pipeline against the 5 live scenarios:

  1. normal_standing  → Expected: SAFE
  2. crouching        → Expected: SAFE
  3. walking          → Expected: SAFE
  4. pushing          → Expected: DANGER
  5. collapse         → Expected: DANGER

Runs each scenario against the most recently saved upload frame (or a
supplied path), prints a pass/fail result, and writes a summary JSON.

Usage:
    # Use most-recent uploaded frames automatically
    python3 scenario_test.py

    # Or supply explicit frames per scenario
    python3 scenario_test.py \
        --standing  /path/to/standing.jpg \
        --crouching /path/to/crouching.jpg \
        --walking   /path/to/walking.jpg \
        --pushing   /path/to/pushing.jpg \
        --collapse  /path/to/collapse.jpg
"""

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

SCRIPT_DIR   = Path(__file__).parent
UPLOADS_DIR  = SCRIPT_DIR.parent.parent / "backend" / "uploads"
OUTPUTS_DIR  = SCRIPT_DIR.parent.parent / "outputs" / "predictions"
INFER_SCRIPT = SCRIPT_DIR / "cv_infer.py"
ML_ENV_FILE  = SCRIPT_DIR.parent / ".env"

# ANSI
R   = "\x1b[31m"; G   = "\x1b[32m"; Y   = "\x1b[33m"
C   = "\x1b[36m"; DIM = "\x1b[2m";  BO  = "\x1b[1m"; RS  = "\x1b[0m"
BGG = "\x1b[42m"; BGR = "\x1b[41m"; BGY = "\x1b[43m"
LINE  = "─" * 68
DLINE = "═" * 68

# ── Scenario definitions ────────────────────────────────────────────────────
SCENARIOS = [
    {"name": "normal_standing", "label": "Normal Standing", "expected": "SAFE"},
    {"name": "crouching",       "label": "Crouching",       "expected": "SAFE"},
    {"name": "walking",         "label": "Walking",         "expected": "SAFE"},
    {"name": "pushing",         "label": "Pushing",         "expected": "DANGER"},
    {"name": "collapse",        "label": "Collapse",        "expected": "DANGER"},
]

SAFE_TYPES = {
    "normal_activity", "non_emergency_downward_motion",
    "person_sitting", "person_standing", "person_walking",
    "person_exercising", "person_bending", "calm_conversation",
    "person_sleeping_bed",
}


def load_env():
    """Load GEMINI_API_KEY from ml/.env if not already set."""
    env = dict(os.environ)
    if env.get("GEMINI_API_KEY"):
        return env
    try:
        for line in ML_ENV_FILE.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            k, _, v = line.partition("=")
            if k.strip() and v.strip() and k.strip() not in env:
                env[k.strip()] = v.strip()
    except Exception:
        pass
    return env


def pick_recent_frame():
    """Return the most recently modified .jpg in uploads/."""
    jpgs = sorted(UPLOADS_DIR.glob("*.jpg"), key=lambda p: p.stat().st_mtime, reverse=True)
    return jpgs[0] if jpgs else None


def run_inference(frame_path: Path, camera_id: str, timestamp: str, env: dict) -> dict:
    """Spawn cv_infer.py and return the parsed detection dict."""
    cmd = [
        sys.executable, str(INFER_SCRIPT),
        "--frame_path", str(frame_path),
        "--camera_id",  camera_id,
        "--timestamp",  timestamp,
    ]
    try:
        result = subprocess.run(
            cmd, capture_output=True, text=True, env=env, timeout=45
        )
        stdout = result.stdout.strip()
        start  = stdout.find("{")
        end    = stdout.rfind("}")
        if start == -1 or end == -1:
            return {"error": f"no JSON in stdout: {stdout[:200]}"}
        return json.loads(stdout[start:end + 1])
    except subprocess.TimeoutExpired:
        return {"error": "inference timed out (45 s)"}
    except json.JSONDecodeError as e:
        return {"error": f"JSON parse error: {e}"}
    except Exception as e:
        return {"error": str(e)}


def verdict(detection: dict) -> str:
    """Return 'SAFE' or 'DANGER' based on event_type."""
    if "error" in detection:
        return "ERROR"
    event = detection.get("event_type", "")
    return "SAFE" if event in SAFE_TYPES else "DANGER"


def print_result(scenario: dict, detection: dict, actual: str, elapsed: float):
    expected = scenario["expected"]
    label    = scenario["label"]
    passed   = (actual == expected)

    icon = "✅" if passed else "❌"
    color = G if passed else R
    bg    = BGG if (actual == "SAFE") else BGR

    event = detection.get("event_type", detection.get("error", "unknown"))
    conf  = detection.get("confidence", 0.0)
    sev   = detection.get("severity", "")

    print(f"\n  {icon}  {BO}{label}{RS}")
    print(f"     Expected : {BO}{expected}{RS}")
    print(f"     Actual   : {bg}{BO} {actual} {RS}  ({color}{event}{RS})  conf={round(conf * 100)}%{(f'  sev={sev}' if sev else '')}")
    print(f"     Status   : {(G + BO + 'PASS' + RS) if passed else (R + BO + 'FAIL' + RS)}  ({elapsed:.1f}s)")


def run_all(frame_map: dict, env: dict) -> list:
    """Run all 5 scenarios. frame_map maps scenario name → Path or None."""
    results = []
    total = len(SCENARIOS)

    print(f"\n{C}{BO}{DLINE}{RS}")
    print(f"{C}{BO}  Hour 10 Scenario Test — IndyVerse Response{RS}")
    print(f"{C}{BO}{DLINE}{RS}")
    print(f"  {DIM}Running {total} scenarios…{RS}\n")

    for idx, scenario in enumerate(SCENARIOS, 1):
        name     = scenario["name"]
        label    = scenario["label"]
        expected = scenario["expected"]

        frame_path = frame_map.get(name)
        if frame_path is None:
            frame_path = pick_recent_frame()

        if frame_path is None or not frame_path.exists():
            print(f"  ⚠️  [{idx}/{total}] {label} — no frame found, skipping")
            results.append({
                "scenario": name, "expected": expected, "actual": "SKIP",
                "passed": False, "error": "no frame available",
            })
            continue

        timestamp = datetime.now(timezone.utc).isoformat()
        cam_id    = f"test_{name}"

        print(f"  [{idx}/{total}]  {BO}{label}{RS}  {DIM}← {frame_path.name}{RS}")

        t0 = time.time()
        detection = run_inference(frame_path, cam_id, timestamp, env)
        elapsed   = time.time() - t0

        act = verdict(detection)
        print_result(scenario, detection, act, elapsed)

        results.append({
            "scenario":  name,
            "label":     label,
            "expected":  expected,
            "actual":    act,
            "passed":    act == expected,
            "event_type": detection.get("event_type", ""),
            "confidence": detection.get("confidence", 0.0),
            "severity":   detection.get("severity", ""),
            "elapsed_s":  round(elapsed, 2),
            "frame":      str(frame_path),
            "error":      detection.get("error"),
        })

    return results


def print_summary(results: list):
    passed = sum(1 for r in results if r["passed"])
    total  = len(results)
    pct    = round(100 * passed / total) if total else 0

    print(f"\n{C}{BO}{DLINE}{RS}")
    print(f"{C}{BO}  Scenario Test Summary{RS}")
    print(f"{C}{LINE}{RS}")

    for r in results:
        icon  = "✅" if r["passed"] else ("⚠️ " if r["actual"] == "SKIP" else "❌")
        color = G if r["passed"] else (Y if r["actual"] == "SKIP" else R)
        print(f"  {icon}  {r['label']:20}  expected={r['expected']:6}  "
              f"got={color}{r['actual']:6}{RS}  event={r.get('event_type','')}")

    print(f"\n  {BO}Result: {passed}/{total} passed ({pct}%){RS}")

    if passed == total:
        print(f"  {G}{BO}🎉  All scenarios passed!{RS}")
    elif passed >= total * 0.6:
        print(f"  {Y}{BO}⚠️  Partial pass — review FAIL scenarios above.{RS}")
    else:
        print(f"  {R}{BO}❌  Multiple failures — check CV/fusion pipeline.{RS}")

    print(f"{C}{BO}{DLINE}{RS}\n")


def save_report(results: list):
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    ts      = datetime.now().strftime("%Y%m%d_%H%M%S")
    outfile = OUTPUTS_DIR / f"hour10_scenario_report_{ts}.json"
    report  = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scenarios":    results,
        "summary": {
            "total":  len(results),
            "passed": sum(1 for r in results if r["passed"]),
            "failed": sum(1 for r in results if not r["passed"] and r["actual"] != "SKIP"),
            "skipped": sum(1 for r in results if r["actual"] == "SKIP"),
        },
    }
    outfile.write_text(json.dumps(report, indent=2))
    print(f"  {DIM}Report saved → {outfile}{RS}")
    return outfile


def main():
    parser = argparse.ArgumentParser(
        description="Hour 10 Scenario Test — IndyVerse Response"
    )
    parser.add_argument("--standing",  type=Path, help="Frame for normal standing scenario")
    parser.add_argument("--crouching", type=Path, help="Frame for crouching scenario")
    parser.add_argument("--walking",   type=Path, help="Frame for walking scenario")
    parser.add_argument("--pushing",   type=Path, help="Frame for pushing scenario")
    parser.add_argument("--collapse",  type=Path, help="Frame for collapse scenario")
    args = parser.parse_args()

    frame_map = {
        "normal_standing": args.standing,
        "crouching":       args.crouching,
        "walking":         args.walking,
        "pushing":         args.pushing,
        "collapse":        args.collapse,
    }

    env     = load_env()
    results = run_all(frame_map, env)
    print_summary(results)
    save_report(results)


if __name__ == "__main__":
    main()

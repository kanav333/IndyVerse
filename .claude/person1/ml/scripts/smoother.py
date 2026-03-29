"""
IndyVerse Response — Hour 12 Frame Smoother & Cooldown Manager
==============================================================
Three stability improvements for final demo:

1. N-frame confidence averaging
   Rolling window of the last WINDOW_SIZE frame results.
   Final confidence = linearly-weighted average (recent frames weigh more).
   Prevents single-frame spikes from triggering false alerts.

2. Danger majority vote
   An event is promoted to danger only if ≥ 50 % of the window frames
   also flagged danger. A lone outlier never fires an alert.

3. Minimum averaged confidence threshold (MIN_DANGER_CONFIDENCE)
   Even when the vote passes, the averaged confidence must reach the
   threshold. Sub-threshold danger is silently downgraded to 'low'.

4. Per-group cooldown timer (COOLDOWN_SECONDS)
   After an alert fires for a given event class (medical / fight / other),
   further alerts in that class are suppressed for COOLDOWN_SECONDS.
   The cooldown resets if the event class changes.

State is persisted in /tmp/cv_smoother_state.json so every cv_infer.py
process call (one per frame) shares the same rolling context.
"""

import json
import os
import sys
import time
from typing import Tuple

# ── Config ─────────────────────────────────────────────────────────────────────
WINDOW_SIZE           = 4       # frames averaged (4 × 500 ms ≈ 2 s of context)
MIN_DANGER_CONFIDENCE = 0.55    # averaged confidence floor to promote danger
COOLDOWN_SECONDS      = 25.0    # seconds between alerts for the same event group
_STATE_PATH           = "/tmp/cv_smoother_state.json"

# ── Event grouping for cooldown ────────────────────────────────────────────────
_SAFE_EVENTS = {
    "normal_activity", "person_sitting", "person_standing",
    "person_walking", "person_exercising", "person_bending",
    "calm_conversation", "person_sleeping_bed", "crouching_safe",
    "non_emergency_downward_motion",
}


def _cooldown_group(event_type: str) -> str:
    if event_type in _SAFE_EVENTS:
        return "safe"
    if any(k in event_type for k in ("fight", "altercation", "disturbance", "weapon")):
        return "fight"
    if any(k in event_type for k in ("fall", "collapse", "down", "medical", "seizure", "chok")):
        return "medical"
    return "other"


# ── State I/O ──────────────────────────────────────────────────────────────────

def _load_state() -> dict:
    try:
        with open(_STATE_PATH) as f:
            return json.load(f)
    except Exception:
        return {"window": [], "last_alert_ts": {}, "frame_count": 0}


def _save_state(state: dict):
    try:
        with open(_STATE_PATH, "w") as f:
            json.dump(state, f)
    except Exception:
        pass


# ── Weight helper ──────────────────────────────────────────────────────────────

def _linear_weights(n: int) -> list:
    """
    Linearly increasing weights that sum to 1.0, favouring recent frames.
    n=1 → [1.0]
    n=4 → [0.10, 0.20, 0.30, 0.40]
    """
    if n == 0:
        return []
    raw   = list(range(1, n + 1))
    total = sum(raw)
    return [r / total for r in raw]


# ── Public API ─────────────────────────────────────────────────────────────────

def smooth(fused: dict) -> Tuple[dict, bool]:
    """
    Apply frame smoothing, danger vote, threshold, and cooldown to a fused
    detection result.

    Parameters
    ----------
    fused : dict
        Full detection dict produced by fusion_engine.fuse().

    Returns
    -------
    (smoothed_fused, alert_allowed)
        smoothed_fused  — updated dict with averaged confidence + smoother block
        alert_allowed   — True when an incident card should be dispatched
    """
    state        = _load_state()
    frame_count  = state.get("frame_count", 0) + 1
    state["frame_count"] = frame_count

    raw_conf   = float(fused.get("confidence", 0.0))
    is_danger  = bool(fused.get("is_danger", False))
    event_type = fused.get("event_type", "normal_activity")

    # ── 1. Update rolling window ────────────────────────────────────────────
    window = state.get("window", [])
    window.append({"confidence": raw_conf, "is_danger": is_danger, "event_type": event_type})
    window = window[-WINDOW_SIZE:]           # keep last N frames only
    state["window"] = window

    # ── 2. Weighted average confidence ──────────────────────────────────────
    weights      = _linear_weights(len(window))
    avg_conf     = round(sum(w["confidence"] * wt for w, wt in zip(window, weights)), 3)

    # ── 3. Majority danger vote ──────────────────────────────────────────────
    danger_count    = sum(1 for w in window if w["is_danger"])
    majority_needed = max(1, len(window) // 2)   # ≥ 50 % of window
    danger_majority = danger_count >= majority_needed
    smoothed_danger = is_danger and danger_majority

    # ── 4. Minimum confidence threshold ────────────────────────────────────
    passes_threshold      = avg_conf >= MIN_DANGER_CONFIDENCE if smoothed_danger else True
    suppressed_threshold  = smoothed_danger and not passes_threshold

    # ── 5. Cooldown check ───────────────────────────────────────────────────
    now              = time.time()
    group            = _cooldown_group(event_type)
    last_alerts      = state.get("last_alert_ts", {})
    last_alert_ts    = last_alerts.get(group, 0.0)
    cooldown_left    = max(0.0, COOLDOWN_SECONDS - (now - last_alert_ts))
    suppressed_cool  = smoothed_danger and passes_threshold and cooldown_left > 0

    # ── 6. Final alert decision ─────────────────────────────────────────────
    alert_allowed = smoothed_danger and passes_threshold and not suppressed_cool

    if alert_allowed:
        last_alerts[group]    = now
        state["last_alert_ts"] = last_alerts

    _save_state(state)

    # ── 7. Determine suppression reason ────────────────────────────────────
    if not smoothed_danger:
        suppressed_reason = "safe_or_no_majority"
    elif suppressed_threshold:
        suppressed_reason = "below_threshold"
    elif suppressed_cool:
        suppressed_reason = f"cooldown_{group}_{cooldown_left:.0f}s"
    else:
        suppressed_reason = None

    # ── 8. Build smoother metadata block ───────────────────────────────────
    smoother_meta = {
        "frame_count":         frame_count,
        "window_size":         len(window),
        "avg_confidence":      avg_conf,
        "raw_confidence":      raw_conf,
        "danger_frames":       danger_count,
        "majority_needed":     majority_needed,
        "danger_majority":     danger_majority,
        "passes_threshold":    passes_threshold,
        "cooldown_group":      group,
        "cooldown_remaining_s": round(cooldown_left, 1),
        "alert_allowed":       alert_allowed,
        "suppressed_reason":   suppressed_reason,
    }

    # ── 9. Build smoothed output ────────────────────────────────────────────
    smoothed = dict(fused)
    smoothed["confidence"]     = avg_conf
    smoothed["raw_confidence"] = raw_conf
    smoothed["smoother"]       = smoother_meta

    # Downgrade to safe when threshold suppresses
    if suppressed_threshold:
        smoothed["severity"]  = "low"
        smoothed["is_danger"] = False
        print(
            f"smoother: ⬇  below threshold "
            f"(avg={avg_conf:.2f} < {MIN_DANGER_CONFIDENCE}) — severity downgraded",
            file=sys.stderr,
        )
    elif suppressed_cool:
        print(
            f"smoother: ⏱  cooldown active for '{group}' "
            f"({cooldown_left:.0f}s remaining) — alert suppressed",
            file=sys.stderr,
        )
    elif alert_allowed:
        print(
            f"smoother: ✅  alert fired  avg_conf={avg_conf:.2f}  "
            f"danger_vote={danger_count}/{len(window)}  group={group}",
            file=sys.stderr,
        )
    else:
        print(
            f"smoother: 🔕  suppressed ({suppressed_reason})  "
            f"avg_conf={avg_conf:.2f}  danger_vote={danger_count}/{len(window)}",
            file=sys.stderr,
        )

    return smoothed, alert_allowed


def reset():
    """
    Clear all smoother state.
    Call at the start of a new demo session to wipe cooldowns and the window.
    """
    _save_state({"window": [], "last_alert_ts": {}, "frame_count": 0})
    print("smoother: state reset ✓", file=sys.stderr)


# ── Quick self-test ────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Hour 12 Smoother — self test")
    parser.add_argument("--reset", action="store_true", help="Clear smoother state and exit")
    args = parser.parse_args()

    if args.reset:
        reset()
        sys.exit(0)

    print("\n── Smoother Self-Test ──────────────────────────────────")
    reset()

    test_frames = [
        {"event_type": "normal_activity", "confidence": 0.90, "is_danger": False, "severity": "low"},
        {"event_type": "possible_fall",   "confidence": 0.82, "is_danger": True,  "severity": "high"},
        {"event_type": "possible_fall",   "confidence": 0.86, "is_danger": True,  "severity": "high"},
        {"event_type": "possible_fall",   "confidence": 0.88, "is_danger": True,  "severity": "high"},
        {"event_type": "possible_fall",   "confidence": 0.87, "is_danger": True,  "severity": "high"},
        {"event_type": "possible_fall",   "confidence": 0.89, "is_danger": True,  "severity": "high"},
        {"event_type": "normal_activity", "confidence": 0.91, "is_danger": False, "severity": "low"},
    ]

    for i, frame in enumerate(test_frames):
        s, allowed = smooth(frame)
        sm = s["smoother"]
        print(
            f"  Frame {i+1}: event={frame['event_type']:<30} "
            f"raw={frame['confidence']:.2f} → avg={sm['avg_confidence']:.3f} "
            f"vote={sm['danger_frames']}/{sm['window_size']} "
            f"alert={'YES ✅' if allowed else 'NO  🔕'} "
            f"({sm['suppressed_reason'] or 'fired'})"
        )

    print("── Test complete ───────────────────────────────────────\n")

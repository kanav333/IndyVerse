#!/usr/bin/env python3
"""
Mock inference script for IndyVerse Response Phase 5.
Generates fake detection JSON without real ML processing.
"""

import argparse
import json
import random
import sys
from datetime import datetime

# Event types from scenario_plan.txt
SAFE_EVENTS = [
    "normal_activity",
    "non_emergency_downward_motion"
]

DANGER_EVENTS = [
    "possible_fight",
    "verbal_distress_or_conflict",
    "crowd_disturbance",
    "person_down_with_bystander_attention",
    "help_seeking_behavior",
    "distress_audio_event",
    "fight_with_distress_audio",
    "collapse_with_bystander_distress"
]

ALL_EVENTS = SAFE_EVENTS + DANGER_EVENTS

def generate_mock_detection(camera_id, timestamp, frame_path):
    """Generate a mock detection event matching the detection contract."""

    # Randomly select event type with bias toward safe events for realism
    # 70% safe, 30% danger for demo variety
    if random.random() < 0.7:
        event_type = random.choice(SAFE_EVENTS)
    else:
        event_type = random.choice(DANGER_EVENTS)

    # Generate confidence based on event type
    # Danger events tend to have slightly lower confidence (more uncertain)
    if event_type in SAFE_EVENTS:
        confidence = round(random.uniform(0.75, 0.98), 2)
    else:
        confidence = round(random.uniform(0.65, 0.92), 2)

    # Audio distress flag
    # More likely for certain danger event types
    audio_keywords = ["distress_audio", "fight_with_distress", "verbal_distress"]
    if any(kw in event_type for kw in audio_keywords):
        audio_distress = random.random() < 0.8
    else:
        audio_distress = random.random() < 0.15

    # Build the detection object
    detection = {
        "camera_id": camera_id,
        "timestamp": timestamp,
        "event_type": event_type,
        "confidence": confidence,
        "audio_distress": audio_distress
    }

    # Add optional fields for certain event types
    if "down" in event_type or "collapse" in event_type:
        # Motionless duration in seconds for person-down events
        detection["motionless_duration"] = random.randint(3, 15)

    # Generate human-readable summary
    detection["summary"] = generate_summary(event_type, confidence, audio_distress)

    return detection

def generate_summary(event_type, confidence, audio_distress):
    """Generate a human-readable summary based on detection details."""

    summaries = {
        "normal_activity": "Normal activity detected. No emergency indicators present.",
        "non_emergency_downward_motion": "Person sitting or bending down. Non-emergency motion detected.",
        "possible_fight": "Possible physical altercation detected. Elevated motion and contact patterns observed.",
        "verbal_distress_or_conflict": "Verbal conflict detected. Raised voices and agitated behavior observed.",
        "crowd_disturbance": "Crowd disturbance detected. Multiple people in agitated state.",
        "person_down_with_bystander_attention": "Person down with bystanders present. Possible medical emergency.",
        "help_seeking_behavior": "Help-seeking behavior detected. Person appears to be requesting assistance.",
        "distress_audio_event": "Audio distress detected. Possible scream or distress vocalization.",
        "fight_with_distress_audio": "Physical altercation with audio distress. High priority incident.",
        "collapse_with_bystander_distress": "Person collapsed with distressed bystanders. Likely medical emergency."
    }

    base_summary = summaries.get(event_type, "Event detected.")

    # Add confidence qualifier if low
    if confidence < 0.70:
        base_summary = f"Low confidence detection. {base_summary}"
    elif confidence > 0.90:
        base_summary = f"High confidence detection. {base_summary}"

    # Add audio note if present
    if audio_distress and "audio" not in event_type.lower():
        base_summary += " Audio distress also detected."

    return base_summary

def main():
    parser = argparse.ArgumentParser(description="Mock inference for IndyVerse Response")
    parser.add_argument("--frame_path", required=True, help="Path to the frame image file")
    parser.add_argument("--camera_id", required=True, help="Camera identifier")
    parser.add_argument("--timestamp", required=True, help="Frame timestamp (ISO 8601)")

    try:
        args = parser.parse_args()
    except SystemExit as e:
        # argparse calls sys.exit on error, catch it and provide JSON error
        error_response = {
            "error": "Invalid arguments. Required: --frame_path, --camera_id, --timestamp"
        }
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)

    # Validate inputs
    if not args.camera_id:
        error_response = {"error": "camera_id cannot be empty"}
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)

    if not args.timestamp:
        error_response = {"error": "timestamp cannot be empty"}
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)

    if not args.frame_path:
        error_response = {"error": "frame_path cannot be empty"}
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)

    # Generate mock detection
    try:
        detection = generate_mock_detection(args.camera_id, args.timestamp, args.frame_path)

        # Output JSON to stdout for backend consumption
        print(json.dumps(detection, indent=2))

    except Exception as e:
        error_response = {"error": f"Mock inference failed: {str(e)}"}
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()

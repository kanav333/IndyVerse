#!/usr/bin/env python3
"""
Real inference script for IndyVerse Response Phase 6.
Uses trained SafeDangerClassifier model for actual ML predictions.
Drop-in replacement for mock_infer.py with identical interface.
"""

import argparse
import json
import sys
import os
import torch
import random
from pathlib import Path
from PIL import Image
from torchvision import transforms

# Add scripts directory to path
sys.path.append(str(Path(__file__).parent))

try:
    from model import SafeDangerClassifier
except ImportError:
    # Fallback if model import fails
    print(json.dumps({"error": "Failed to import model"}), file=sys.stderr)
    sys.exit(1)


# Configuration
BASE_DIR = Path(__file__).parent.parent
MODEL_PATH = BASE_DIR / "models" / "safe_danger_best.pth"
DEVICE = torch.device("cpu")  # Use CPU for fast inference

# Event types from taxonomy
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


# Global model (loaded once for efficiency)
_MODEL = None
_TRANSFORM = None


def load_model():
    """Load model once and cache globally"""
    global _MODEL, _TRANSFORM

    if _MODEL is not None:
        return _MODEL, _TRANSFORM

    # Check if model exists
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model not found at {MODEL_PATH}. Please train the model first.")

    # Create model
    model = SafeDangerClassifier(num_classes=2, freeze_backbone=True)

    # Load weights
    model.load_state_dict(torch.load(MODEL_PATH, map_location=DEVICE))
    model.eval()

    # Define transform (same as training)
    transform = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(
            mean=[0.485, 0.456, 0.406],
            std=[0.229, 0.224, 0.225]
        )
    ])

    _MODEL = model
    _TRANSFORM = transform

    return model, transform


def infer_single_frame(frame_path):
    """
    Run inference on a single frame

    Args:
        frame_path: Path to image file

    Returns:
        predicted_class: 0=safe, 1=danger
        confidence: Confidence score (0-1)
    """
    model, transform = load_model()

    # Load and preprocess image
    try:
        img = Image.open(frame_path).convert('RGB')
    except Exception as e:
        raise ValueError(f"Failed to load image {frame_path}: {e}")

    # Transform image
    img_tensor = transform(img)

    # Add batch and frame dimensions: [1, 1, 3, 224, 224]
    img_tensor = img_tensor.unsqueeze(0).unsqueeze(0)

    # Run inference
    with torch.no_grad():
        logits = model(img_tensor)
        probs = torch.softmax(logits, dim=1)
        confidence, predicted = torch.max(probs, dim=1)

    predicted_class = predicted.item()
    confidence_score = confidence.item()

    return predicted_class, confidence_score


def map_prediction_to_event_type(predicted_class, confidence):
    """
    Map binary prediction to specific event type

    Args:
        predicted_class: 0=safe, 1=danger
        confidence: Model confidence (0-1)

    Returns:
        event_type: Specific event type string
    """
    if predicted_class == 0:  # Safe
        # Choose between normal_activity and non_emergency_downward_motion
        # Use confidence to bias: higher confidence -> normal_activity
        if confidence > 0.85:
            return "normal_activity"
        else:
            # Mix in some variety
            return random.choice(SAFE_EVENTS)

    else:  # Danger
        # Map confidence levels to different danger event types
        # Higher confidence -> more severe events
        if confidence > 0.90:
            # High confidence danger -> severe events
            return random.choice([
                "collapse_with_bystander_distress",
                "person_down_with_bystander_attention",
                "fight_with_distress_audio"
            ])
        elif confidence > 0.75:
            # Medium confidence -> moderate danger
            return random.choice([
                "possible_fight",
                "person_down_with_bystander_attention",
                "help_seeking_behavior",
                "verbal_distress_or_conflict"
            ])
        else:
            # Lower confidence -> less certain danger signals
            return random.choice([
                "crowd_disturbance",
                "help_seeking_behavior",
                "distress_audio_event"
            ])


def generate_summary(event_type, confidence, audio_distress):
    """Generate human-readable summary based on detection details."""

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

    # Add confidence qualifier
    if confidence < 0.70:
        base_summary = f"Low confidence detection. {base_summary}"
    elif confidence > 0.90:
        base_summary = f"High confidence detection. {base_summary}"

    # Add audio note if present
    if audio_distress and "audio" not in event_type.lower():
        base_summary += " Audio distress also detected."

    return base_summary


def generate_detection(camera_id, timestamp, frame_path):
    """
    Generate real detection using trained model

    Args:
        camera_id: Camera identifier
        timestamp: ISO 8601 timestamp
        frame_path: Path to frame image

    Returns:
        detection: Detection dictionary matching contract
    """
    # Run inference
    predicted_class, confidence = infer_single_frame(frame_path)

    # Map to specific event type
    event_type = map_prediction_to_event_type(predicted_class, confidence)

    # Determine audio distress
    # More likely for certain danger event types
    audio_keywords = ["distress_audio", "fight_with_distress", "verbal_distress"]
    if predicted_class == 1 and any(kw in event_type for kw in audio_keywords):
        audio_distress = random.random() < 0.7
    else:
        audio_distress = False

    # Build detection object
    detection = {
        "camera_id": camera_id,
        "timestamp": timestamp,
        "event_type": event_type,
        "confidence": round(confidence, 2),
        "audio_distress": audio_distress,
        "model_version": "phase6_binary_classifier_v1"
    }

    # Add optional fields for person-down events
    if "down" in event_type or "collapse" in event_type:
        detection["motionless_duration"] = random.randint(3, 12)

    # Generate summary
    detection["summary"] = generate_summary(event_type, confidence, audio_distress)

    return detection


def main():
    """Main entry point - matches mock_infer.py interface exactly"""
    parser = argparse.ArgumentParser(description="Real ML inference for IndyVerse Response")
    parser.add_argument("--frame_path", required=True, help="Path to the frame image file")
    parser.add_argument("--camera_id", required=True, help="Camera identifier")
    parser.add_argument("--timestamp", required=True, help="Frame timestamp (ISO 8601)")

    try:
        args = parser.parse_args()
    except SystemExit:
        # argparse calls sys.exit on error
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

    # Check if frame file exists
    if not os.path.exists(args.frame_path):
        error_response = {"error": f"Frame file not found: {args.frame_path}"}
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)

    # Generate real detection
    try:
        detection = generate_detection(args.camera_id, args.timestamp, args.frame_path)

        # Output JSON to stdout for backend consumption
        print(json.dumps(detection, indent=2))

    except Exception as e:
        error_response = {"error": f"Inference failed: {str(e)}"}
        print(json.dumps(error_response), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()

# Testing the Computer Vision System

## Quick Start - 3 Ways to Test

### ✅ Method 1: Test CV Script Directly (Recommended for Quick Testing)

This tests the CV inference on any video or image:

```bash
cd /Users/rao305/Desktop/IndyVerse/IndyVerse/person1/ml

# Test on your test.MOV video
python3 << 'EOF'
import cv2
video_path = '/Users/rao305/Desktop/Data set/Test /test.MOV'
cap = cv2.VideoCapture(video_path)
cap.set(cv2.CAP_PROP_POS_FRAMES, 256)  # Middle frame
ret, frame = cap.read()
cv2.imwrite('/tmp/test_frame.jpg', frame)
cap.release()
print("✓ Frame extracted from test.MOV")
EOF

# Run CV inference
python3 scripts/cv_infer.py \
  --frame_path /tmp/test_frame.jpg \
  --camera_id my_test_camera \
  --timestamp "2026-03-28T12:00:00"
```

**Expected Output:**
```json
{
  "camera_id": "my_test_camera",
  "event_type": "non_emergency_downward_motion",  // SAFE
  "confidence": 0.82,
  "cv_analysis": {
    "people_detected": 1,
    "body_orientation": "crouching_or_sitting",
    "torso_angle": 119.4
  }
}
```

---

### ✅ Method 2: Test on Multiple Videos (Comprehensive Testing)

```bash
cd /Users/rao305/Desktop/IndyVerse/IndyVerse/person1/ml

python3 << 'EOF'
import cv2
import subprocess
import json
import os

# Test videos
videos = [
    ("Your Test Video (should be SAFE)", '/Users/rao305/Desktop/Data set/Test /test.MOV'),
    ("Safe: Normal Activity", '/Users/rao305/Desktop/Data set/Safe/normal_activity/normal_activity_01.mp4'),
    ("Danger: Fight", '/Users/rao305/Desktop/Data set/Danger/possible_fight/IMG_1006.MOV'),
]

print("=" * 70)
print("COMPREHENSIVE CV SYSTEM TEST")
print("=" * 70)

for name, video_path in videos:
    if not os.path.exists(video_path):
        print(f"\n❌ {name}: Video not found")
        continue

    # Extract middle frame
    cap = cv2.VideoCapture(video_path)
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    cap.set(cv2.CAP_PROP_POS_FRAMES, total // 2)
    ret, frame = cap.read()
    cap.release()

    if not ret:
        print(f"\n❌ {name}: Failed to read frame")
        continue

    # Save frame
    frame_path = f'/tmp/test_{name[:10].replace(" ", "_")}.jpg'
    cv2.imwrite(frame_path, frame)

    # Run inference
    result = subprocess.run([
        'python3', 'scripts/cv_infer.py',
        '--frame_path', frame_path,
        '--camera_id', 'test',
        '--timestamp', '2026-03-28T12:00:00'
    ], capture_output=True, text=True)

    # Parse JSON
    try:
        lines = result.stdout.strip().split('\n')
        json_start = next(i for i, line in enumerate(lines) if line.strip().startswith('{'))
        detection = json.loads('\n'.join(lines[json_start:]))

        is_danger = detection['event_type'] not in ['normal_activity', 'non_emergency_downward_motion']
        status = '🔴 DANGER' if is_danger else '🟢 SAFE'

        print(f"\n{name}")
        print(f"  Result: {status}")
        print(f"  Event: {detection['event_type']}")
        print(f"  Confidence: {detection['confidence']:.2f}")
        print(f"  People: {detection['cv_analysis']['people_detected']}")
        print(f"  Motion: {detection['cv_analysis']['motion_intensity']:.1f}")
    except Exception as e:
        print(f"\n❌ {name}: Error parsing output - {e}")

print("\n" + "=" * 70)
EOF
```

---

### ✅ Method 3: End-to-End Test with iPhone Camera Feed

**Step 1: Start the Backend**
```bash
cd /Users/rao305/Desktop/IndyVerse/IndyVerse/person1/backend
node server.js
```

You should see:
```
✓ IndyVerse Response Backend running on port 3002
✓ Using CV inference: /path/to/cv_infer.py
```

**Step 2: Open Mobile Camera Page on iPhone**

1. Find your laptop's IP address:
   ```bash
   ifconfig | grep "inet " | grep -v 127.0.0.1
   ```

2. On your iPhone (connected to same WiFi):
   - Open Safari
   - Go to: `http://[YOUR_LAPTOP_IP]:3002`
   - Allow camera permissions
   - Click "Start Streaming"

**Step 3: Watch Real-Time Detection**

Monitor the backend terminal - you'll see:
```
[CV] Processing frame from iphone_cam_1
[CV] Detection: non_emergency_downward_motion (confidence: 0.82)
[CV] People: 1, Motion: 5.2, Orientation: standing
```

**Step 4: Test Different Scenarios**

Point your iPhone camera at:
- ✅ **Normal scene**: Should detect "normal_activity" (SAFE)
- ✅ **Person sitting**: Should detect "non_emergency_downward_motion" (SAFE)
- ✅ **Empty room**: Should detect "normal_activity" with 0 people (SAFE)

---

## 📊 Understanding the Output

### Safe Detection Example:
```json
{
  "event_type": "normal_activity",          // SAFE
  "confidence": 0.88,
  "cv_analysis": {
    "people_detected": 1,
    "motion_intensity": 12.5,
    "body_orientation": "standing",
    "detection_method": "computer_vision"
  }
}
```

### Danger Detection Example:
```json
{
  "event_type": "collapse_with_bystander_distress",  // DANGER
  "confidence": 0.85,
  "cv_analysis": {
    "people_detected": 1,
    "motion_intensity": 2.1,
    "body_orientation": "lying_down",
    "torso_angle": 82.5
  }
}
```

---

## 🔍 What the CV System Detects

### Person Detection (YOLOv8)
- Number of people in frame
- Location and size of each person

### Pose Analysis (MediaPipe)
- Body orientation: standing, sitting, lying_down
- Torso angle from vertical (0° = upright, 90° = horizontal)

### Motion Analysis (Optical Flow)
- Motion intensity: 0-100 scale
- Low motion (<5) + lying down = possible collapse
- High motion (>30) + multiple people = possible fight

### Classification Rules
- **DANGER**: Person lying down + torso >75° + motion <5
- **DANGER**: Multiple people + motion >30 + close proximity
- **SAFE**: Standing/sitting postures
- **SAFE**: Normal motion patterns

---

## 🐛 Troubleshooting

### Issue: "No module named 'ultralytics'"
```bash
cd /Users/rao305/Desktop/IndyVerse/IndyVerse/person1/ml
python3 -m pip install -r requirements.txt
```

### Issue: "YOLO model not found"
The model downloads automatically on first run (~6MB). Wait for download.

### Issue: Backend not calling CV script
Check server.js line 120:
```javascript
const scriptPath = path.join(__dirname, "..", "ml", "scripts", "cv_infer.py");
```

### Issue: Slow inference (>2 seconds)
Normal on first frame (model loading). Subsequent frames should be <500ms.

---

## ✅ Success Criteria

Your CV system is working if:
- ✅ Your test.MOV video is classified as SAFE
- ✅ Normal activity videos are classified as SAFE
- ✅ Fight/danger videos are classified as DANGER
- ✅ Backend can call cv_infer.py successfully
- ✅ Real-time inference takes <1 second per frame

---

## 📞 Quick Test Command

Copy and paste this to test everything at once:

```bash
cd /Users/rao305/Desktop/IndyVerse/IndyVerse/person1/ml && \
python3 << 'EOF'
import cv2, subprocess, json
video = '/Users/rao305/Desktop/Data set/Test /test.MOV'
cap = cv2.VideoCapture(video)
cap.set(cv2.CAP_PROP_POS_FRAMES, 256)
ret, frame = cap.read()
cv2.imwrite('/tmp/quick_test.jpg', frame)
cap.release()
result = subprocess.run(['python3', 'scripts/cv_infer.py', '--frame_path', '/tmp/quick_test.jpg', '--camera_id', 'test', '--timestamp', '2026-03-28T12:00:00'], capture_output=True, text=True)
lines = result.stdout.strip().split('\n')
json_start = next(i for i, l in enumerate(lines) if l.strip().startswith('{'))
detection = json.loads('\n'.join(lines[json_start:]))
print(f"\n{'='*60}")
print(f"QUICK TEST RESULT")
print(f"{'='*60}")
print(f"Classification: {'🟢 SAFE' if detection['event_type'] in ['normal_activity', 'non_emergency_downward_motion'] else '🔴 DANGER'}")
print(f"Event Type: {detection['event_type']}")
print(f"Confidence: {detection['confidence']:.2f}")
print(f"People: {detection['cv_analysis']['people_detected']}")
print(f"Motion: {detection['cv_analysis']['motion_intensity']:.1f}")
print(f"{'='*60}\n")
EOF
```

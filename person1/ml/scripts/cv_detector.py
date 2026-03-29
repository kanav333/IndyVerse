"""
Computer Vision Detector for IndyVerse Response
Uses YOLOv8 + MediaPipe + Motion Analysis for proper scene understanding

Pipeline:
  Step 1 — Person detection (YOLOv8)
  Step 2 — Pose / body position (MediaPipe)
  Step 3 — Motion analysis (optical flow, persisted across process calls via /tmp)
  Step 4 — Rule-based danger logic

Danger:
  person lying down + minimal motion (immediately) / confirmed after ~3 s
  rapid motion between 2+ people (bboxes overlapping / very close)
  collapse + no recovery
Safe:
  person standing
  person sitting in chair / on furniture
  person bending briefly (motion present)
  calm walking / conversation
"""

import sys
import os
import json
import time
import cv2
import numpy as np
import mediapipe as mp
from ultralytics import YOLO
from pathlib import Path

# /tmp state files — survive separate process calls (same machine filesystem)
_PREV_FRAME_PATH  = "/tmp/cv_prev_frame.npy"
_DANGER_STATE_PATH = "/tmp/cv_danger_state.json"

# Frame interval on the mobile app (500 ms), so 6 frames ≈ 3 seconds
_FRAMES_FOR_3_SECONDS = 6


class CVDetector:
    """
    Full CV pipeline: YOLOv8 people detection, MediaPipe pose estimation,
    optical-flow motion (persisted), rule-based classification.
    """

    def __init__(self, yolo_model='yolov8n.pt'):
        self.yolo = YOLO(yolo_model)
        self.mp_pose = mp.solutions.pose
        self.pose = self.mp_pose.Pose(
            static_image_mode=True,
            model_complexity=1,
            min_detection_confidence=0.4,
            min_tracking_confidence=0.4,
        )
        # stderr only — backend parses stdout as pure JSON
        print(f"✓ CV Detector initialized with {yolo_model}", file=sys.stderr)

    # ──────────────────────────────────────────────────────────────
    # Step 1 — Person detection
    # ──────────────────────────────────────────────────────────────

    def detect_people(self, frame):
        """
        Detect people using YOLOv8.

        Returns list of dicts:
            bbox (x1,y1,x2,y2), confidence,
            bbox_aspect_ratio (w/h) — >1.0 = wider than tall = horizontal,
            bbox_bottom_fraction — how far down the person's feet are (0–1),
            bbox_top_fraction    — how far down the person's head is (0–1),
            bbox_height_fraction — body height relative to frame height.
        """
        results = self.yolo(frame, classes=[0], verbose=False)
        h, w = frame.shape[:2]

        people = []
        for result in results:
            for box in result.boxes:
                conf = float(box.conf[0])
                if conf > 0.35:
                    x1, y1, x2, y2 = [int(v) for v in box.xyxy[0].cpu().numpy()]
                    bw = max(x2 - x1, 1)
                    bh = max(y2 - y1, 1)
                    people.append({
                        'bbox':                (x1, y1, x2, y2),
                        'confidence':          conf,
                        'bbox_aspect_ratio':   bw / bh,    # >1 = lying
                        'bbox_bottom_fraction': y2 / h,
                        'bbox_top_fraction':    y1 / h,
                        'bbox_height_fraction': bh / h,
                    })
        return people

    # ──────────────────────────────────────────────────────────────
    # Step 2 — Pose / body position
    # ──────────────────────────────────────────────────────────────

    def estimate_pose(self, frame, bbox=None):
        """
        Estimate pose using MediaPipe Pose.
        Returns a pose dict, or None if landmarks not detected.
        """
        frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

        if bbox is not None:
            x1, y1, x2, y2 = bbox
            pad = 20
            fh, fw = frame.shape[:2]
            x1 = max(0, x1 - pad)
            y1 = max(0, y1 - pad)
            x2 = min(fw, x2 + pad)
            y2 = min(fh, y2 + pad)
            crop = frame_rgb[y1:y2, x1:x2]
            if crop.size == 0:
                return None
            frame_rgb = crop

        results = self.pose.process(frame_rgb)
        if results.pose_landmarks is None:
            return None

        lm = results.pose_landmarks.landmark
        PL = self.mp_pose.PoseLandmark

        nose       = lm[PL.NOSE]
        l_shoulder = lm[PL.LEFT_SHOULDER]
        r_shoulder = lm[PL.RIGHT_SHOULDER]
        l_hip      = lm[PL.LEFT_HIP]
        r_hip      = lm[PL.RIGHT_HIP]
        l_knee     = lm[PL.LEFT_KNEE]
        r_knee     = lm[PL.RIGHT_KNEE]

        shoulder_y = (l_shoulder.y + r_shoulder.y) / 2
        hip_y      = (l_hip.y    + r_hip.y)    / 2

        return {
            'landmarks':        lm,
            'nose_y':           nose.y,
            'shoulder_y':       shoulder_y,
            'hip_y':            hip_y,
            'knee_y':           (l_knee.y + r_knee.y) / 2,
            'torso_angle':      self._calculate_torso_angle(l_shoulder, r_shoulder, l_hip, r_hip),
            'body_orientation': self._estimate_orientation(nose, l_shoulder, r_shoulder, l_hip, r_hip),
        }

    def _calculate_torso_angle(self, l_shoulder, r_shoulder, l_hip, r_hip):
        """
        Torso angle from vertical.
        0° = upright, 90° = fully horizontal.
        MediaPipe y increases downward, so hip_y > shoulder_y for upright person.
        """
        sh_x = (l_shoulder.x + r_shoulder.x) / 2
        sh_y = (l_shoulder.y + r_shoulder.y) / 2
        hi_x = (l_hip.x + r_hip.x) / 2
        hi_y = (l_hip.y + r_hip.y) / 2

        dx = sh_x - hi_x
        dy = hi_y - sh_y   # positive when shoulders are above hips (upright)

        if abs(dx) < 1e-6 and abs(dy) < 1e-6:
            return 0.0
        return float(np.degrees(np.arctan2(abs(dx), max(abs(dy), 1e-6))))

    def _estimate_orientation(self, nose, l_shoulder, r_shoulder, l_hip, r_hip):
        """
        Classify body orientation from nose/shoulder/hip y-positions.

        Returns one of: 'standing' | 'crouching_or_sitting' | 'sitting_or_down' | 'lying_down'
        """
        nose_y     = nose.y
        shoulder_y = (l_shoulder.y + r_shoulder.y) / 2
        hip_y      = (l_hip.y    + r_hip.y)    / 2

        vertical_span = abs(nose_y - hip_y)
        horiz_span    = abs((l_shoulder.x + r_shoulder.x) / 2 - (l_hip.x + r_hip.x) / 2)
        aspect        = horiz_span / max(vertical_span, 0.01)

        if aspect > 1.5:
            return 'lying_down'
        if vertical_span > 0.40:
            return 'standing'
        if vertical_span < 0.22:
            return 'sitting_or_down'
        return 'crouching_or_sitting'

    # ──────────────────────────────────────────────────────────────
    # Step 3 — Motion analysis
    # ──────────────────────────────────────────────────────────────

    def calculate_motion(self, frame):
        """
        Optical-flow motion intensity (0–100).
        Saves compressed gray frame to /tmp so motion is tracked across
        separate process calls (each frame spawns a new Python process).
        """
        gray  = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        small = cv2.resize(gray, (320, 240))

        motion_intensity = 0.0

        if os.path.exists(_PREV_FRAME_PATH):
            try:
                prev = np.load(_PREV_FRAME_PATH)
                if prev.shape == small.shape:
                    flow = cv2.calcOpticalFlowFarneback(
                        prev, small, None,
                        pyr_scale=0.5, levels=3, winsize=15,
                        iterations=3, poly_n=5, poly_sigma=1.2, flags=0,
                    )
                    mag, _ = cv2.cartToPolar(flow[..., 0], flow[..., 1])
                    motion_intensity = float(min(np.mean(mag) * 10, 100))
            except Exception:
                pass

        try:
            np.save(_PREV_FRAME_PATH, small)
        except Exception:
            pass

        return motion_intensity

    # ──────────────────────────────────────────────────────────────
    # Duration state helpers  (3-second motionless rule)
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    def _load_danger_state():
        try:
            with open(_DANGER_STATE_PATH) as f:
                return json.load(f)
        except Exception:
            return {"consecutive_danger_frames": 0, "event_type": None, "first_ts": None}

    @staticmethod
    def _save_danger_state(state):
        try:
            with open(_DANGER_STATE_PATH, "w") as f:
                json.dump(state, f)
        except Exception:
            pass

    def _update_danger_state(self, is_danger, event_type):
        """
        Track consecutive danger frames.
        Returns (consecutive_frames, elapsed_seconds).
        Resets counter on safe frame.
        """
        state = self._load_danger_state()

        if is_danger:
            state["consecutive_danger_frames"] = state.get("consecutive_danger_frames", 0) + 1
            state["event_type"] = event_type
            if not state.get("first_ts"):
                state["first_ts"] = time.time()
            elapsed = time.time() - state["first_ts"]
        else:
            state["consecutive_danger_frames"] = 0
            state["event_type"] = None
            state["first_ts"] = None
            elapsed = 0.0

        self._save_danger_state(state)
        return state["consecutive_danger_frames"], elapsed

    # ──────────────────────────────────────────────────────────────
    # Full scene analysis
    # ──────────────────────────────────────────────────────────────

    def analyze_scene(self, frame):
        """Run Step 1 + 2 + 3 and return a scene dict."""
        people = self.detect_people(frame)
        motion = self.calculate_motion(frame)

        poses = []
        for person in people:
            pose_data = self.estimate_pose(frame, person['bbox'])
            if pose_data:
                poses.append({'person': person, 'pose': pose_data})

        h, w = frame.shape[:2]
        return {
            'num_people':       len(people),
            'people_detected':  people,
            'poses':            poses,
            'motion_intensity': motion,
            'frame_size':       (w, h),
        }

    # ──────────────────────────────────────────────────────────────
    # Step 4 — Rule-based danger logic
    # ──────────────────────────────────────────────────────────────

    def classify_danger(self, scene):
        """
        Rule-based danger classification using CV scene understanding.

        Rule priority (first match wins):
          1. No people detected           → SAFE
          2. Person bbox is horizontal    → DANGER (lying / fallen)
          3. Pose: head below hips        → DANGER (collapsed forward)
          4. Pose: lying_down orientation → DANGER
          5. Pose: torso highly angled    → DANGER (possible fall)
          6. Person on FLOOR motionless   → DANGER (must be low in frame)
          7. 2+ people with overlapping or very-close bboxes AND motion > 10  → DANGER (fight)
          8. 2+ people with high motion (any proximity)  → DANGER (crowd/fight)
          9. Single person, very high motion             → DANGER (distress)
         10. Everyone standing / normal posture          → SAFE
        """
        num_people = scene['num_people']
        motion     = scene['motion_intensity']
        poses      = scene['poses']
        people     = scene['people_detected']

        # ── Rule 1: No people ────────────────────────────────────
        if num_people == 0:
            self._update_danger_state(False, None)
            return {
                'is_danger': False,
                'event_type': 'normal_activity',
                'confidence': 0.95,
                'reason': 'No people detected in frame',
                'details': {'motion': motion, 'people_count': 0},
            }

        # ── Rule 2: Bounding-box aspect ratio (w/h > 1) ──────────
        # Person wider than tall → horizontal → lying down
        for person in people:
            ar = person.get('bbox_aspect_ratio', 0.5)
            if ar > 1.0:
                evt = ('person_down_with_bystander_attention'
                       if num_people > 1 else 'medical_collapse')
                frames, elapsed = self._update_danger_state(True, evt)
                confidence = min(0.88 + 0.05 * (frames // _FRAMES_FOR_3_SECONDS), 0.97)
                return {
                    'is_danger': True,
                    'event_type': evt,
                    'confidence': round(confidence, 2),
                    'reason': f'Person bounding box is horizontal (w/h={ar:.2f}) — likely lying down',
                    'details': {'aspect_ratio': ar, 'people_count': num_people,
                                'motion': motion, 'consecutive_frames': frames,
                                'elapsed_seconds': round(elapsed, 1)},
                }

        # ── Rules 3–5: Pose-based fallen detection ───────────────
        for pose_info in poses:
            pose        = pose_info['pose']
            orientation = pose['body_orientation']
            torso_angle = pose['torso_angle']
            nose_y      = pose['nose_y']
            hip_y       = pose['hip_y']

            # Head below hips = collapsed / fell forward
            if nose_y > hip_y + 0.08:
                evt = 'possible_fall'
                frames, elapsed = self._update_danger_state(True, evt)
                return {
                    'is_danger': True,
                    'event_type': evt,
                    'confidence': 0.82,
                    'reason': (f'Head detected below hip level '
                               f'(nose_y={nose_y:.2f} > hip_y={hip_y:.2f})'),
                    'details': {'orientation': orientation, 'motion': motion,
                                'people_count': num_people, 'consecutive_frames': frames},
                }

            if orientation == 'lying_down':
                evt = ('person_down_with_bystander_attention'
                       if num_people > 1 else 'collapse_with_bystander_distress')
                frames, elapsed = self._update_danger_state(True, evt)
                confidence = min(0.80 + 0.05 * (frames // _FRAMES_FOR_3_SECONDS), 0.95)
                return {
                    'is_danger': True,
                    'event_type': evt,
                    'confidence': round(confidence, 2),
                    'reason': f'Person lying down (torso={torso_angle:.0f}°)',
                    'details': {'torso_angle': torso_angle, 'motion': motion,
                                'people_count': num_people, 'consecutive_frames': frames,
                                'elapsed_seconds': round(elapsed, 1)},
                }

            # Very horizontal torso from a sitting/crouching pose
            if torso_angle > 55 and orientation in ('sitting_or_down', 'crouching_or_sitting'):
                evt = 'possible_fall'
                frames, elapsed = self._update_danger_state(True, evt)
                return {
                    'is_danger': True,
                    'event_type': evt,
                    'confidence': 0.72,
                    'reason': f'Torso highly angled from horizontal (torso={torso_angle:.0f}°)',
                    'details': {'torso_angle': torso_angle, 'motion': motion,
                                'people_count': num_people, 'consecutive_frames': frames},
                }

        # ── Rule 6: Person on FLOOR, motionless ──────────────────
        # Key guard: bbox_bottom_fraction > 0.72 means the person extends
        # to the very bottom of the frame — they're on the ground, not
        # sitting upright in a chair/sofa at mid-frame height.
        for pose_info in poses:
            orientation = pose_info['pose']['body_orientation']
            person      = pose_info['person']
            bottom_frac = person.get('bbox_bottom_fraction', 0.5)
            height_frac = person.get('bbox_height_fraction', 0.5)

            on_floor = bottom_frac > 0.72 and height_frac < 0.55
            if (orientation in ('sitting_or_down', 'crouching_or_sitting')
                    and motion < 5 and on_floor):
                evt = 'person_down_motionless'
                frames, elapsed = self._update_danger_state(True, evt)
                # Confidence grows with time: 0.55 at first frame → 0.85 after 3 s
                confidence = min(0.55 + 0.05 * (frames // 2), 0.85)
                return {
                    'is_danger': True,
                    'event_type': evt,
                    'confidence': round(confidence, 2),
                    'reason': (f'Person on floor, not moving '
                               f'(orient={orientation}, motion={motion:.1f}, '
                               f'frames={frames}, elapsed={elapsed:.1f}s)'),
                    'details': {'orientation': orientation, 'motion': motion,
                                'consecutive_frames': frames,
                                'elapsed_seconds': round(elapsed, 1),
                                'people_count': num_people},
                }

        # ── Rule 7: Multiple people — fight / aggressive contact ──
        # Require actual motion OR true bbox overlap (physical contact).
        if num_people >= 2:
            bboxes    = [p['bbox'] for p in people]
            overlapping = self._bboxes_overlap(bboxes)
            close       = self._people_are_close(bboxes)

            if overlapping and motion > 5:
                evt = 'possible_fight'
                frames, elapsed = self._update_danger_state(True, evt)
                return {
                    'is_danger': True,
                    'event_type': evt,
                    'confidence': 0.82,
                    'reason': f'People bounding boxes overlap with motion (motion={motion:.1f})',
                    'details': {'people_count': num_people, 'motion': motion,
                                'consecutive_frames': frames},
                }

            if close and motion > 12:
                evt = 'possible_fight'
                frames, elapsed = self._update_danger_state(True, evt)
                return {
                    'is_danger': True,
                    'event_type': evt,
                    'confidence': 0.75,
                    'reason': f'Multiple people very close with elevated motion (motion={motion:.1f})',
                    'details': {'people_count': num_people, 'motion': motion,
                                'consecutive_frames': frames},
                }

        # ── Rule 8: High motion with 2+ people (any distance) ────
        if num_people >= 2 and motion > 30:
            evt = 'crowd_disturbance'
            frames, elapsed = self._update_danger_state(True, evt)
            return {
                'is_danger': True,
                'event_type': evt,
                'confidence': 0.65,
                'reason': f'Multiple people with high motion (motion={motion:.1f})',
                'details': {'people_count': num_people, 'motion': motion,
                            'consecutive_frames': frames},
            }

        # ── Rule 9: Single person, very high motion ───────────────
        if num_people == 1 and motion > 35:
            evt = 'help_seeking_behavior'
            frames, elapsed = self._update_danger_state(True, evt)
            return {
                'is_danger': True,
                'event_type': evt,
                'confidence': 0.65,
                'reason': f'Single person with erratic high motion (motion={motion:.1f})',
                'details': {'motion': motion, 'people_count': 1,
                            'consecutive_frames': frames},
            }

        # ── Rule 10: SAFE — normal activity ──────────────────────
        self._update_danger_state(False, None)
        orientations = [p['pose']['body_orientation'] for p in poses]
        return {
            'is_danger': False,
            'event_type': 'normal_activity',
            'confidence': 0.88,
            'reason': (f'{num_people} person(s) with normal posture '
                       f'(motion={motion:.1f})'),
            'details': {
                'people_count': num_people,
                'motion': motion,
                'orientations': orientations,
            },
        }

    # ──────────────────────────────────────────────────────────────
    # Proximity helpers
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    def _bboxes_overlap(bboxes):
        """True if ANY two bounding boxes physically intersect."""
        for i in range(len(bboxes)):
            for j in range(i + 1, len(bboxes)):
                x1a, y1a, x2a, y2a = bboxes[i]
                x1b, y1b, x2b, y2b = bboxes[j]
                if (min(x2a, x2b) > max(x1a, x1b) and
                        min(y2a, y2b) > max(y1a, y1b)):
                    return True
        return False

    @staticmethod
    def _people_are_close(bboxes, threshold=0.5):
        """
        True if any two people are very close (center-to-center < threshold × avg_width).
        threshold=0.5 means centers must be within half the average body width.
        """
        for i in range(len(bboxes)):
            for j in range(i + 1, len(bboxes)):
                x1a, y1a, x2a, y2a = bboxes[i]
                x1b, y1b, x2b, y2b = bboxes[j]
                cax, cay = (x1a + x2a) / 2, (y1a + y2a) / 2
                cbx, cby = (x1b + x2b) / 2, (y1b + y2b) / 2
                dist   = np.sqrt((cax - cbx) ** 2 + (cay - cby) ** 2)
                avg_w  = ((x2a - x1a) + (x2b - x1b)) / 2
                if dist < avg_w * threshold:
                    return True
        return False


# ──────────────────────────────────────────────────────────────────
# Standalone test
# ──────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    print("Testing CV Detector...", file=sys.stderr)
    detector = CVDetector()
    test_path = "/tmp/test_frame.jpg"
    if Path(test_path).exists():
        frame  = cv2.imread(test_path)
        scene  = detector.analyze_scene(frame)
        result = detector.classify_danger(scene)
        print(f"People: {scene['num_people']}  Motion: {scene['motion_intensity']:.2f}", file=sys.stderr)
        print(f"Verdict: {'DANGER' if result['is_danger'] else 'SAFE'} — {result['event_type']}", file=sys.stderr)
        print(f"Reason:  {result['reason']}", file=sys.stderr)
    else:
        print(f"No test frame at {test_path}", file=sys.stderr)

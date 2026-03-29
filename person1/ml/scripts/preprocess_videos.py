"""
Video Preprocessing Script for IndyVerse Response Phase 6
Extracts frames from videos and creates train/test splits
"""

import os
import cv2
import pandas as pd
import numpy as np
from pathlib import Path
from tqdm import tqdm
from sklearn.model_selection import train_test_split
import subprocess

# Configuration
BASE_DIR = Path(__file__).parent.parent
RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
FRAMES_DIR = PROCESSED_DIR / "frames"
N_FRAMES = 8  # Extract 8 uniformly sampled frames per video
FRAME_SIZE = (224, 224)
TEST_SIZE = 0.2
RANDOM_STATE = 42


def extract_frames(video_path, output_dir, n_frames=N_FRAMES, size=FRAME_SIZE):
    """
    Extract uniformly sampled frames from a video

    Args:
        video_path: Path to video file
        output_dir: Directory to save frames
        n_frames: Number of frames to extract
        size: Target frame size (width, height)

    Returns:
        Number of frames extracted
    """
    output_dir.mkdir(parents=True, exist_ok=True)

    # Open video
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        print(f"Error: Could not open video {video_path}")
        return 0

    # Get video properties
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS)

    if total_frames < n_frames:
        print(f"Warning: Video {video_path} has only {total_frames} frames, less than requested {n_frames}")
        n_frames = total_frames

    # Calculate frame indices to sample uniformly
    frame_indices = np.linspace(0, total_frames - 1, n_frames, dtype=int)

    # Extract frames
    extracted_count = 0
    for i, frame_idx in enumerate(frame_indices):
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
        ret, frame = cap.read()

        if ret:
            # Resize frame
            frame_resized = cv2.resize(frame, size)

            # Save frame
            frame_path = output_dir / f"frame_{i:04d}.jpg"
            cv2.imwrite(str(frame_path), frame_resized)
            extracted_count += 1
        else:
            print(f"Warning: Could not read frame {frame_idx} from {video_path}")

    cap.release()
    return extracted_count


def create_metadata():
    """
    Walk through raw data directories and create metadata for all videos

    Returns:
        DataFrame with columns: video_id, video_path, frame_dir, label, num_frames, category
    """
    metadata_list = []

    # Process Safe videos (in subdirectories)
    safe_dir = RAW_DIR / "Safe"
    if safe_dir.exists():
        print(f"\nProcessing Safe videos from {safe_dir}")

        # Find all subdirectories
        safe_subdirs = [d for d in safe_dir.iterdir() if d.is_dir()]

        for subdir in safe_subdirs:
            category = subdir.name
            safe_videos = list(subdir.glob("*.MOV")) + list(subdir.glob("*.mov")) + \
                         list(subdir.glob("*.mp4")) + list(subdir.glob("*.avi"))

            for video_path in tqdm(safe_videos, desc=f"Safe/{category}"):
                video_id = video_path.stem
                frame_dir = FRAMES_DIR / f"safe_{category}_{video_id}"

                # Extract frames
                num_frames = extract_frames(video_path, frame_dir)

                if num_frames > 0:
                    metadata_list.append({
                        'video_id': f"safe_{category}_{video_id}",
                        'video_path': str(video_path),
                        'frame_dir': str(frame_dir),
                        'label': 'safe',
                        'num_frames': num_frames,
                        'category': category
                    })

    # Process Danger videos (in subdirectories)
    danger_dir = RAW_DIR / "Danger"
    if danger_dir.exists():
        print(f"\nProcessing Danger videos from {danger_dir}")

        # Find all subdirectories
        danger_subdirs = [d for d in danger_dir.iterdir() if d.is_dir()]

        for subdir in danger_subdirs:
            category = subdir.name
            danger_videos = list(subdir.glob("*.MOV")) + list(subdir.glob("*.mov")) + \
                           list(subdir.glob("*.mp4")) + list(subdir.glob("*.avi"))

            for video_path in tqdm(danger_videos, desc=f"Danger/{category}"):
                video_id = video_path.stem
                frame_dir = FRAMES_DIR / f"danger_{category}_{video_id}"

                # Extract frames
                num_frames = extract_frames(video_path, frame_dir)

                if num_frames > 0:
                    metadata_list.append({
                        'video_id': f"danger_{category}_{video_id}",
                        'video_path': str(video_path),
                        'frame_dir': str(frame_dir),
                        'label': 'danger',
                        'num_frames': num_frames,
                        'category': category
                    })

    # Create DataFrame
    df = pd.DataFrame(metadata_list)
    print(f"\nTotal videos processed: {len(df)}")
    print(f"Safe videos: {len(df[df['label'] == 'safe'])}")
    print(f"Danger videos: {len(df[df['label'] == 'danger'])}")

    return df


def create_splits(df, test_size=TEST_SIZE, random_state=RANDOM_STATE):
    """
    Create stratified train/test splits

    Args:
        df: DataFrame with metadata
        test_size: Proportion of test set
        random_state: Random seed for reproducibility

    Returns:
        train_df, test_df
    """
    # Stratified split to maintain safe/danger ratio
    train_df, test_df = train_test_split(
        df,
        test_size=test_size,
        stratify=df['label'],
        random_state=random_state
    )

    print(f"\nTrain set: {len(train_df)} videos")
    print(f"  Safe: {len(train_df[train_df['label'] == 'safe'])}")
    print(f"  Danger: {len(train_df[train_df['label'] == 'danger'])}")

    print(f"\nTest set: {len(test_df)} videos")
    print(f"  Safe: {len(test_df[test_df['label'] == 'safe'])}")
    print(f"  Danger: {len(test_df[test_df['label'] == 'danger'])}")

    return train_df, test_df


def main():
    """Main preprocessing pipeline"""
    print("=" * 60)
    print("IndyVerse Response - Phase 6 Video Preprocessing")
    print("=" * 60)

    # Create output directories
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)

    # Step 1: Extract frames and create metadata
    print("\n[Step 1] Extracting frames from videos...")
    metadata_df = create_metadata()

    # Save metadata
    metadata_path = PROCESSED_DIR / "metadata.csv"
    metadata_df.to_csv(metadata_path, index=False)
    print(f"\nMetadata saved to: {metadata_path}")

    # Step 2: Create train/test splits
    print("\n[Step 2] Creating train/test splits...")
    train_df, test_df = create_splits(metadata_df)

    # Save splits
    train_path = PROCESSED_DIR / "train.csv"
    test_path = PROCESSED_DIR / "test.csv"

    train_df.to_csv(train_path, index=False)
    test_df.to_csv(test_path, index=False)

    print(f"\nTrain split saved to: {train_path}")
    print(f"Test split saved to: {test_path}")

    print("\n" + "=" * 60)
    print("Preprocessing complete!")
    print("=" * 60)
    print(f"\nOutput summary:")
    print(f"  - Frames directory: {FRAMES_DIR}")
    print(f"  - Total frames: {len(metadata_df) * N_FRAMES}")
    print(f"  - Metadata: {metadata_path}")
    print(f"  - Train split: {train_path}")
    print(f"  - Test split: {test_path}")


if __name__ == "__main__":
    main()

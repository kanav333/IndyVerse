"""
Dataset class for IndyVerse Response Phase 6
Loads video frames and creates PyTorch dataset
"""

import os
import torch
import pandas as pd
from pathlib import Path
from PIL import Image
from glob import glob
from torch.utils.data import Dataset
from torchvision import transforms


class VideoFrameDataset(Dataset):
    """
    Loads all frames for a video, returns (frames_tensor, label)

    frames_tensor shape: [num_frames, 3, 224, 224]
    label: 0=safe, 1=danger
    """

    def __init__(self, metadata_csv, transform=None):
        """
        Args:
            metadata_csv: Path to CSV file with video metadata
            transform: Optional transforms to apply to frames
        """
        self.df = pd.read_csv(metadata_csv)
        self.transform = transform if transform is not None else self.default_transform()

    def default_transform(self):
        """Default transformation pipeline for frames"""
        return transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(
                mean=[0.485, 0.456, 0.406],  # ImageNet means
                std=[0.229, 0.224, 0.225]     # ImageNet stds
            )
        ])

    def __len__(self):
        """Return number of videos in dataset"""
        return len(self.df)

    def __getitem__(self, idx):
        """
        Load all frames for a video

        Args:
            idx: Index of video

        Returns:
            frames_tensor: Tensor of shape [num_frames, 3, 224, 224]
            label: 0 for safe, 1 for danger
        """
        row = self.df.iloc[idx]

        # Get all frame paths for this video
        frame_dir = row['frame_dir']
        frame_paths = sorted(glob(f"{frame_dir}/*.jpg"))

        if len(frame_paths) == 0:
            raise ValueError(f"No frames found in {frame_dir}")

        # Load and transform each frame
        frames = []
        for fp in frame_paths:
            try:
                img = Image.open(fp).convert('RGB')
                frame_tensor = self.transform(img)
                frames.append(frame_tensor)
            except Exception as e:
                print(f"Warning: Could not load frame {fp}: {e}")
                continue

        if len(frames) == 0:
            raise ValueError(f"Could not load any frames from {frame_dir}")

        # Stack frames into tensor [num_frames, 3, 224, 224]
        frames_tensor = torch.stack(frames, dim=0)

        # Convert label to integer: 0=safe, 1=danger
        label = 1 if row['label'] == 'danger' else 0

        return frames_tensor, label


def collate_fn(batch):
    """
    Custom collate function to handle variable number of frames per video

    Args:
        batch: List of (frames_tensor, label) tuples

    Returns:
        frames: Tensor of shape [batch_size, max_frames, 3, 224, 224] (padded if needed)
        labels: Tensor of shape [batch_size]
        lengths: Tensor of shape [batch_size] with actual number of frames per video
    """
    frames_list, labels_list = zip(*batch)

    # Get max number of frames in this batch
    max_frames = max(f.shape[0] for f in frames_list)

    # Pad shorter videos with zeros
    padded_frames = []
    lengths = []

    for frames in frames_list:
        num_frames = frames.shape[0]
        lengths.append(num_frames)

        if num_frames < max_frames:
            # Pad with zeros
            padding = torch.zeros(max_frames - num_frames, 3, 224, 224)
            padded = torch.cat([frames, padding], dim=0)
            padded_frames.append(padded)
        else:
            padded_frames.append(frames)

    # Stack into batch
    frames_batch = torch.stack(padded_frames, dim=0)
    labels_batch = torch.tensor(labels_list, dtype=torch.long)
    lengths_batch = torch.tensor(lengths, dtype=torch.long)

    return frames_batch, labels_batch, lengths_batch


# Test the dataset
if __name__ == "__main__":
    from pathlib import Path

    BASE_DIR = Path(__file__).parent.parent
    train_csv = BASE_DIR / "data" / "processed" / "train.csv"
    test_csv = BASE_DIR / "data" / "processed" / "test.csv"

    print("Testing VideoFrameDataset...")
    print("=" * 60)

    # Test train dataset
    print("\n[Train Dataset]")
    train_dataset = VideoFrameDataset(train_csv)
    print(f"Number of videos: {len(train_dataset)}")

    # Test loading a sample
    frames, label = train_dataset[0]
    print(f"Sample frames shape: {frames.shape}")
    print(f"Sample label: {label} ({'danger' if label == 1 else 'safe'})")

    # Test test dataset
    print("\n[Test Dataset]")
    test_dataset = VideoFrameDataset(test_csv)
    print(f"Number of videos: {len(test_dataset)}")

    # Test loading a sample
    frames, label = test_dataset[0]
    print(f"Sample frames shape: {frames.shape}")
    print(f"Sample label: {label} ({'danger' if label == 1 else 'safe'})")

    # Test DataLoader with custom collate function
    print("\n[DataLoader Test]")
    from torch.utils.data import DataLoader

    train_loader = DataLoader(
        train_dataset,
        batch_size=4,
        shuffle=True,
        collate_fn=collate_fn
    )

    frames_batch, labels_batch, lengths_batch = next(iter(train_loader))
    print(f"Batch frames shape: {frames_batch.shape}")
    print(f"Batch labels shape: {labels_batch.shape}")
    print(f"Batch lengths: {lengths_batch}")
    print(f"Labels: {labels_batch}")

    print("\n" + "=" * 60)
    print("Dataset test complete!")

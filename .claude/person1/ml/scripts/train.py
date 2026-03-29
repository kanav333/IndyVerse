"""
Training pipeline for IndyVerse Response Phase 6
Trains SafeDangerClassifier on video frame data
"""

import os
import sys
import time
import torch
import torch.nn as nn
import torch.optim as optim
import pandas as pd
from pathlib import Path
from tqdm import tqdm
from torch.utils.data import DataLoader

# Add scripts directory to path
sys.path.append(str(Path(__file__).parent))

from dataset import VideoFrameDataset, collate_fn
from model import SafeDangerClassifier


# Configuration
BASE_DIR = Path(__file__).parent.parent
DATA_DIR = BASE_DIR / "data" / "processed"
MODELS_DIR = BASE_DIR / "models"
OUTPUTS_DIR = BASE_DIR / "outputs"
LOGS_DIR = OUTPUTS_DIR / "logs"

# Training hyperparameters
BATCH_SIZE = 4
NUM_EPOCHS = 20
LEARNING_RATE = 0.001
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
RANDOM_SEED = 42

# Create output directories
MODELS_DIR.mkdir(parents=True, exist_ok=True)
LOGS_DIR.mkdir(parents=True, exist_ok=True)


def set_seed(seed):
    """Set random seed for reproducibility"""
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def train_epoch(model, dataloader, criterion, optimizer, device):
    """
    Train for one epoch

    Returns:
        avg_loss: Average loss for the epoch
        accuracy: Accuracy for the epoch
    """
    model.train()
    running_loss = 0.0
    correct = 0
    total = 0

    pbar = tqdm(dataloader, desc="Training")
    for frames, labels, lengths in pbar:
        # Move data to device
        frames = frames.to(device)
        labels = labels.to(device)
        lengths = lengths.to(device)

        # Zero gradients
        optimizer.zero_grad()

        # Forward pass
        outputs = model(frames, lengths)

        # Compute loss
        loss = criterion(outputs, labels)

        # Backward pass
        loss.backward()

        # Update weights
        optimizer.step()

        # Statistics
        running_loss += loss.item() * frames.size(0)
        _, predicted = torch.max(outputs.data, 1)
        total += labels.size(0)
        correct += (predicted == labels).sum().item()

        # Update progress bar
        pbar.set_postfix({
            'loss': f'{loss.item():.4f}',
            'acc': f'{100 * correct / total:.2f}%'
        })

    avg_loss = running_loss / total
    accuracy = 100 * correct / total

    return avg_loss, accuracy


def evaluate(model, dataloader, criterion, device):
    """
    Evaluate model on validation/test set

    Returns:
        avg_loss: Average loss
        accuracy: Accuracy
    """
    model.eval()
    running_loss = 0.0
    correct = 0
    total = 0

    with torch.no_grad():
        pbar = tqdm(dataloader, desc="Evaluating")
        for frames, labels, lengths in pbar:
            # Move data to device
            frames = frames.to(device)
            labels = labels.to(device)
            lengths = lengths.to(device)

            # Forward pass
            outputs = model(frames, lengths)

            # Compute loss
            loss = criterion(outputs, labels)

            # Statistics
            running_loss += loss.item() * frames.size(0)
            _, predicted = torch.max(outputs.data, 1)
            total += labels.size(0)
            correct += (predicted == labels).sum().item()

            # Update progress bar
            pbar.set_postfix({
                'loss': f'{loss.item():.4f}',
                'acc': f'{100 * correct / total:.2f}%'
            })

    avg_loss = running_loss / total
    accuracy = 100 * correct / total

    return avg_loss, accuracy


def train_model():
    """Main training function"""
    print("=" * 70)
    print("IndyVerse Response - Phase 6 Model Training")
    print("=" * 70)

    # Set random seed
    set_seed(RANDOM_SEED)

    # Device info
    print(f"\nDevice: {DEVICE}")
    if torch.cuda.is_available():
        print(f"GPU: {torch.cuda.get_device_name(0)}")

    # Load datasets
    print("\n[Step 1] Loading datasets...")
    train_csv = DATA_DIR / "train.csv"
    test_csv = DATA_DIR / "test.csv"

    train_dataset = VideoFrameDataset(train_csv)
    test_dataset = VideoFrameDataset(test_csv)

    print(f"Train videos: {len(train_dataset)}")
    print(f"Test videos: {len(test_dataset)}")

    # Create dataloaders
    train_loader = DataLoader(
        train_dataset,
        batch_size=BATCH_SIZE,
        shuffle=True,
        collate_fn=collate_fn,
        num_workers=0  # Use 0 for compatibility
    )

    test_loader = DataLoader(
        test_dataset,
        batch_size=BATCH_SIZE,
        shuffle=False,
        collate_fn=collate_fn,
        num_workers=0
    )

    # Create model
    print("\n[Step 2] Creating model...")
    model = SafeDangerClassifier(num_classes=2, freeze_backbone=True)
    model = model.to(DEVICE)

    # Count parameters
    total_params = sum(p.numel() for p in model.parameters())
    trainable_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
    print(f"Total parameters: {total_params:,}")
    print(f"Trainable parameters: {trainable_params:,}")

    # Loss function and optimizer
    criterion = nn.CrossEntropyLoss()
    optimizer = optim.Adam(model.parameters(), lr=LEARNING_RATE)

    # Training loop
    print(f"\n[Step 3] Training for {NUM_EPOCHS} epochs...")
    print(f"Batch size: {BATCH_SIZE}")
    print(f"Learning rate: {LEARNING_RATE}")

    best_acc = 0.0
    best_epoch = 0
    training_log = []

    for epoch in range(NUM_EPOCHS):
        print(f"\n{'=' * 70}")
        print(f"Epoch {epoch + 1}/{NUM_EPOCHS}")
        print('=' * 70)

        epoch_start = time.time()

        # Train
        train_loss, train_acc = train_epoch(model, train_loader, criterion, optimizer, DEVICE)

        # Evaluate
        val_loss, val_acc = evaluate(model, test_loader, criterion, DEVICE)

        epoch_time = time.time() - epoch_start

        # Print statistics
        print(f"\nEpoch {epoch + 1} Summary:")
        print(f"  Train Loss: {train_loss:.4f} | Train Acc: {train_acc:.2f}%")
        print(f"  Val Loss:   {val_loss:.4f} | Val Acc:   {val_acc:.2f}%")
        print(f"  Time: {epoch_time:.2f}s")

        # Save best model
        if val_acc > best_acc:
            best_acc = val_acc
            best_epoch = epoch + 1
            best_model_path = MODELS_DIR / "safe_danger_best.pth"
            torch.save(model.state_dict(), best_model_path)
            print(f"  ✓ Best model saved! (Val Acc: {val_acc:.2f}%)")

        # Log metrics
        training_log.append({
            'epoch': epoch + 1,
            'train_loss': train_loss,
            'train_acc': train_acc,
            'val_loss': val_loss,
            'val_acc': val_acc,
            'time': epoch_time,
            'timestamp': time.strftime('%Y-%m-%d %H:%M:%S')
        })

    # Save final model
    final_model_path = MODELS_DIR / "safe_danger_final.pth"
    torch.save(model.state_dict(), final_model_path)

    # Save training log
    log_df = pd.DataFrame(training_log)
    log_path = LOGS_DIR / "training_log.csv"
    log_df.to_csv(log_path, index=False)

    # Summary
    print("\n" + "=" * 70)
    print("Training Complete!")
    print("=" * 70)
    print(f"\nBest Validation Accuracy: {best_acc:.2f}% (Epoch {best_epoch})")
    print(f"\nModel saved to:")
    print(f"  Best: {best_model_path}")
    print(f"  Final: {final_model_path}")
    print(f"\nTraining log saved to: {log_path}")

    return model, log_df


if __name__ == "__main__":
    train_model()

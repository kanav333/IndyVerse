"""
Evaluation script for IndyVerse Response Phase 6
Generates metrics, confusion matrix, and visualizations
"""

import os
import sys
import torch
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
from pathlib import Path
from tqdm import tqdm
from torch.utils.data import DataLoader
from sklearn.metrics import confusion_matrix, classification_report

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
PREDICTIONS_DIR = OUTPUTS_DIR / "predictions"
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# Create output directories
PREDICTIONS_DIR.mkdir(parents=True, exist_ok=True)


def evaluate_model(model, dataloader, device):
    """
    Evaluate model and collect predictions

    Returns:
        all_labels: Ground truth labels
        all_preds: Predicted labels
        all_probs: Prediction probabilities
        all_video_ids: Video IDs
    """
    model.eval()

    all_labels = []
    all_preds = []
    all_probs = []

    with torch.no_grad():
        pbar = tqdm(dataloader, desc="Evaluating")
        for frames, labels, lengths in pbar:
            # Move data to device
            frames = frames.to(device)
            labels = labels.to(device)
            lengths = lengths.to(device)

            # Forward pass
            outputs = model(frames, lengths)

            # Get predictions and probabilities
            probs = torch.softmax(outputs, dim=1)
            preds = torch.argmax(probs, dim=1)

            # Collect results
            all_labels.extend(labels.cpu().numpy())
            all_preds.extend(preds.cpu().numpy())
            all_probs.extend(probs.cpu().numpy())

    return np.array(all_labels), np.array(all_preds), np.array(all_probs)


def generate_confusion_matrix(y_true, y_pred, save_path):
    """Generate and save confusion matrix"""
    cm = confusion_matrix(y_true, y_pred)

    plt.figure(figsize=(8, 6))
    plt.imshow(cm, interpolation='nearest', cmap=plt.cm.Blues)
    plt.title('Confusion Matrix: Safe vs Danger Classification')
    plt.colorbar()

    classes = ['Safe', 'Danger']
    tick_marks = np.arange(len(classes))
    plt.xticks(tick_marks, classes)
    plt.yticks(tick_marks, classes)

    # Add text annotations
    thresh = cm.max() / 2.
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            plt.text(j, i, format(cm[i, j], 'd'),
                    ha="center", va="center",
                    color="white" if cm[i, j] > thresh else "black",
                    fontsize=20)

    plt.ylabel('True Label')
    plt.xlabel('Predicted Label')
    plt.tight_layout()
    plt.savefig(save_path, dpi=150, bbox_inches='tight')
    plt.close()

    print(f"Confusion matrix saved to: {save_path}")


def generate_training_curves(log_path, save_path):
    """Generate and save training curves"""
    df = pd.read_csv(log_path)

    fig, axes = plt.subplots(1, 2, figsize=(14, 5))

    # Loss curves
    axes[0].plot(df['epoch'], df['train_loss'], 'b-', label='Train Loss', linewidth=2)
    axes[0].plot(df['epoch'], df['val_loss'], 'r-', label='Val Loss', linewidth=2)
    axes[0].set_xlabel('Epoch')
    axes[0].set_ylabel('Loss')
    axes[0].set_title('Training and Validation Loss')
    axes[0].legend()
    axes[0].grid(True, alpha=0.3)

    # Accuracy curves
    axes[1].plot(df['epoch'], df['train_acc'], 'b-', label='Train Acc', linewidth=2)
    axes[1].plot(df['epoch'], df['val_acc'], 'r-', label='Val Acc', linewidth=2)
    axes[1].set_xlabel('Epoch')
    axes[1].set_ylabel('Accuracy (%)')
    axes[1].set_title('Training and Validation Accuracy')
    axes[1].legend()
    axes[1].grid(True, alpha=0.3)

    plt.tight_layout()
    plt.savefig(save_path, dpi=150, bbox_inches='tight')
    plt.close()

    print(f"Training curves saved to: {save_path}")


def save_per_video_predictions(test_dataset, y_pred, y_probs, save_path):
    """Save per-video predictions to CSV"""
    df = test_dataset.df

    predictions = []
    for i in range(len(df)):
        video_id = df.iloc[i]['video_id']
        true_label = 'danger' if df.iloc[i]['label'] == 'danger' else 'safe'
        pred_label = 'danger' if y_pred[i] == 1 else 'safe'
        safe_conf = y_probs[i][0]
        danger_conf = y_probs[i][1]

        predictions.append({
            'video_id': video_id,
            'true_label': true_label,
            'predicted_label': pred_label,
            'safe_confidence': safe_conf,
            'danger_confidence': danger_conf,
            'correct': true_label == pred_label
        })

    pred_df = pd.DataFrame(predictions)
    pred_df.to_csv(save_path, index=False)

    print(f"Per-video predictions saved to: {save_path}")
    print(f"\nPredictions summary:")
    print(pred_df.to_string())


def main():
    """Main evaluation function"""
    print("=" * 70)
    print("IndyVerse Response - Phase 6 Model Evaluation")
    print("=" * 70)

    # Device info
    print(f"\nDevice: {DEVICE}")

    # Load test dataset
    print("\n[Step 1] Loading test dataset...")
    test_csv = DATA_DIR / "test.csv"
    test_dataset = VideoFrameDataset(test_csv)
    print(f"Test videos: {len(test_dataset)}")

    test_loader = DataLoader(
        test_dataset,
        batch_size=4,
        shuffle=False,
        collate_fn=collate_fn,
        num_workers=0
    )

    # Load best model
    print("\n[Step 2] Loading best model...")
    model = SafeDangerClassifier(num_classes=2, freeze_backbone=True)
    model_path = MODELS_DIR / "safe_danger_best.pth"

    if not model_path.exists():
        print(f"Error: Model not found at {model_path}")
        print("Please run train.py first to train the model.")
        return

    model.load_state_dict(torch.load(model_path, map_location=DEVICE))
    model = model.to(DEVICE)
    print(f"Model loaded from: {model_path}")

    # Evaluate
    print("\n[Step 3] Evaluating model on test set...")
    y_true, y_pred, y_probs = evaluate_model(model, test_loader, DEVICE)

    # Calculate metrics
    print("\n[Step 4] Calculating metrics...")
    accuracy = (y_true == y_pred).mean() * 100

    print(f"\nTest Accuracy: {accuracy:.2f}%")

    # Classification report
    print("\nClassification Report:")
    print("=" * 70)
    target_names = ['Safe', 'Danger']
    report = classification_report(y_true, y_pred, target_names=target_names)
    print(report)

    # Confusion matrix
    print("\n[Step 5] Generating confusion matrix...")
    cm_path = LOGS_DIR / "confusion_matrix.png"
    generate_confusion_matrix(y_true, y_pred, cm_path)

    # Training curves
    print("\n[Step 6] Generating training curves...")
    log_path = LOGS_DIR / "training_log.csv"
    if log_path.exists():
        curves_path = LOGS_DIR / "training_curves.png"
        generate_training_curves(log_path, curves_path)
    else:
        print(f"Warning: Training log not found at {log_path}")

    # Per-video predictions
    print("\n[Step 7] Saving per-video predictions...")
    pred_path = PREDICTIONS_DIR / "test_predictions.csv"
    save_per_video_predictions(test_dataset, y_pred, y_probs, pred_path)

    # Summary
    print("\n" + "=" * 70)
    print("Evaluation Complete!")
    print("=" * 70)
    print(f"\nTest Accuracy: {accuracy:.2f}%")
    print(f"\nOutputs saved to:")
    print(f"  - Confusion Matrix: {cm_path}")
    if log_path.exists():
        print(f"  - Training Curves: {curves_path}")
    print(f"  - Predictions: {pred_path}")


if __name__ == "__main__":
    main()

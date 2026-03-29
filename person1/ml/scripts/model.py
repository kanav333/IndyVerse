"""
Model architecture for IndyVerse Response Phase 6
Binary classifier: Safe vs Danger using MobileNetV3 + temporal pooling
"""

import torch
import torch.nn as nn
import torchvision


class SafeDangerClassifier(nn.Module):
    """
    Binary classifier for safe vs danger events

    Architecture:
    - Backbone: MobileNetV3-Large (pretrained on ImageNet)
    - Feature extraction: 960-dim features per frame
    - Temporal aggregation: Average pooling across frames
    - Classifier: 2-layer MLP (960 → 128 → 2)

    Input: [batch, num_frames, 3, 224, 224]
    Output: [batch, 2] (logits for safe/danger)
    """

    def __init__(self, num_classes=2, freeze_backbone=True, dropout=0.3):
        """
        Args:
            num_classes: Number of output classes (2 for binary: safe/danger)
            freeze_backbone: Whether to freeze MobileNetV3 backbone
            dropout: Dropout probability in classifier head
        """
        super(SafeDangerClassifier, self).__init__()

        # Load pretrained MobileNetV3-Large
        mobilenet = torchvision.models.mobilenet_v3_large(pretrained=True)

        # Extract backbone (all layers except final classifier)
        # MobileNetV3 structure: features + avgpool + classifier
        # We want features + avgpool
        self.backbone = nn.Sequential(
            mobilenet.features,
            mobilenet.avgpool
        )

        # Freeze backbone parameters if requested
        if freeze_backbone:
            for param in self.backbone.parameters():
                param.requires_grad = False
            print("Backbone frozen. Only training classifier head.")
        else:
            print("Backbone unfrozen. Training full model.")

        # Feature dimension from MobileNetV3-Large
        self.feature_dim = 960

        # Classifier head
        self.classifier = nn.Sequential(
            nn.Linear(self.feature_dim, 128),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(128, num_classes)
        )

        # Initialize classifier weights
        self._init_classifier()

    def _init_classifier(self):
        """Initialize classifier head with xavier uniform"""
        for m in self.classifier.modules():
            if isinstance(m, nn.Linear):
                nn.init.xavier_uniform_(m.weight)
                if m.bias is not None:
                    nn.init.constant_(m.bias, 0)

    def forward(self, x, lengths=None):
        """
        Forward pass

        Args:
            x: Tensor of shape [batch, num_frames, 3, 224, 224]
            lengths: Optional tensor of shape [batch] with actual frame counts
                     (for handling padded sequences)

        Returns:
            logits: Tensor of shape [batch, num_classes]
        """
        batch_size, num_frames, c, h, w = x.shape

        # Reshape to process all frames at once
        # [batch, num_frames, 3, 224, 224] -> [batch*num_frames, 3, 224, 224]
        x = x.view(batch_size * num_frames, c, h, w)

        # Extract features from backbone
        # Output: [batch*num_frames, feature_dim, 1, 1]
        features = self.backbone(x)

        # Flatten spatial dimensions
        # [batch*num_frames, feature_dim, 1, 1] -> [batch*num_frames, feature_dim]
        features = features.view(batch_size * num_frames, self.feature_dim)

        # Reshape back to batch dimension
        # [batch*num_frames, feature_dim] -> [batch, num_frames, feature_dim]
        features = features.view(batch_size, num_frames, self.feature_dim)

        # Temporal pooling (average across frames)
        if lengths is not None:
            # Mask out padded frames if lengths provided
            # Create mask: [batch, num_frames, 1]
            mask = torch.arange(num_frames, device=x.device).unsqueeze(0).expand(batch_size, -1)
            mask = (mask < lengths.unsqueeze(1)).unsqueeze(2).float()

            # Apply mask and compute mean
            masked_features = features * mask
            pooled = masked_features.sum(dim=1) / lengths.unsqueeze(1).float()
        else:
            # Simple average pooling across all frames
            pooled = features.mean(dim=1)

        # Classify
        # [batch, feature_dim] -> [batch, num_classes]
        logits = self.classifier(pooled)

        return logits

    def extract_features(self, x):
        """
        Extract features without classification (useful for visualization)

        Args:
            x: Tensor of shape [batch, num_frames, 3, 224, 224]

        Returns:
            features: Tensor of shape [batch, num_frames, feature_dim]
        """
        batch_size, num_frames, c, h, w = x.shape

        x = x.view(batch_size * num_frames, c, h, w)
        features = self.backbone(x)
        features = features.view(batch_size * num_frames, self.feature_dim)
        features = features.view(batch_size, num_frames, self.feature_dim)

        return features


# Test the model
if __name__ == "__main__":
    print("Testing SafeDangerClassifier...")
    print("=" * 60)

    # Create model
    model = SafeDangerClassifier(num_classes=2, freeze_backbone=True)

    # Count parameters
    total_params = sum(p.numel() for p in model.parameters())
    trainable_params = sum(p.numel() for p in model.parameters() if p.requires_grad)

    print(f"\nModel Parameters:")
    print(f"  Total: {total_params:,}")
    print(f"  Trainable: {trainable_params:,}")
    print(f"  Frozen: {total_params - trainable_params:,}")

    # Test forward pass with dummy input
    print("\n[Test 1] Forward pass without lengths")
    dummy_input = torch.randn(2, 8, 3, 224, 224)
    output = model(dummy_input)
    print(f"Input shape: {dummy_input.shape}")
    print(f"Output shape: {output.shape}")
    print(f"Output logits: {output}")

    # Test with variable lengths (padded sequences)
    print("\n[Test 2] Forward pass with lengths (handling padding)")
    dummy_input = torch.randn(2, 8, 3, 224, 224)
    lengths = torch.tensor([5, 8])  # First video has 5 frames, second has 8
    output = model(dummy_input, lengths=lengths)
    print(f"Input shape: {dummy_input.shape}")
    print(f"Lengths: {lengths}")
    print(f"Output shape: {output.shape}")
    print(f"Output logits: {output}")

    # Test feature extraction
    print("\n[Test 3] Feature extraction")
    features = model.extract_features(dummy_input)
    print(f"Input shape: {dummy_input.shape}")
    print(f"Features shape: {features.shape}")

    # Test predictions
    print("\n[Test 4] Predictions")
    with torch.no_grad():
        probs = torch.softmax(output, dim=1)
        preds = torch.argmax(probs, dim=1)
        confidences = torch.max(probs, dim=1)[0]

    print(f"Probabilities: {probs}")
    print(f"Predictions: {preds} (0=safe, 1=danger)")
    print(f"Confidences: {confidences}")

    print("\n" + "=" * 60)
    print("Model test complete!")

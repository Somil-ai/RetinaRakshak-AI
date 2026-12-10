import os
import time
import uuid
import cv2
import torch
from torchvision import transforms
from ai_engine.classification.model import DRClassifier, DR_CLASSES
from ai_engine.uncertainty.mc_dropout import estimate_mc_uncertainty
from ai_engine.explainability.cam import generate_grad_cam, generate_score_cam
from ai_engine.segmentation.unet import run_lesion_segmentation

WEIGHTS_PATH = os.path.abspath(
    os.path.join("..", "trained_models", "efficientnet_b3_dr.pth")
)
MODEL_VERSION = "efficientnet_b3_v1.0"

_model_cache = None
_weights_loaded = False

_transform = transforms.Compose([
    transforms.ToPILImage(),
    transforms.Resize((300, 300)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])


def get_model():
    global _model_cache, _weights_loaded
    if _model_cache is None:
        model = DRClassifier(num_classes=5)
        if os.path.exists(WEIGHTS_PATH):
            state = torch.load(WEIGHTS_PATH, map_location="cpu", weights_only=True)
            model.load_state_dict(state)
            _weights_loaded = True
        else:
            _weights_loaded = False
        model.eval()
        _model_cache = model
    return _model_cache, _weights_loaded


def generate_lazy_scorecam(image_path: str, predicted_grade: int, prefix: str) -> str:
    """Computes Score-CAM on demand and saves it to disk for caching."""
    model, _ = get_model()
    img_bgr = cv2.imread(image_path)
    if img_bgr is None:
        raise ValueError("Unable to read image for Score-CAM generation.")
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    tensor = _transform(img_rgb).unsqueeze(0)
    return generate_score_cam(model, tensor, int(predicted_grade), img_bgr, prefix)


def run_dr_classification(image_path: str) -> dict:
    start = time.time()
    model, weights_loaded = get_model()

    img_bgr = cv2.imread(image_path)
    if img_bgr is None:
        raise ValueError("Unable to read preprocessed image for inference.")
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    tensor = _transform(img_rgb).unsqueeze(0)

    # 1. Monte-Carlo Dropout Uncertainty (also gives robust mean probabilities)
    uncertainty = estimate_mc_uncertainty(model, tensor, num_passes=8)
    probs = uncertainty["mean_probabilities"]

    predicted_grade = int(max(range(5), key=lambda i: probs[i]))
    predicted_label = DR_CLASSES[predicted_grade]
    confidence = round(probs[predicted_grade], 4)
    referable_status = "Referable" if predicted_grade >= 2 else "Non-Referable"

    # 2. Fast Explainable AI: Grad-CAM immediately; Score-CAM deferred (lazy on-demand)
    prefix = uuid.uuid4().hex[:10]
    gradcam_path = generate_grad_cam(model, tensor, predicted_grade, img_bgr, prefix)

    # 3. Pixel-Level Lesion Segmentation (4-Class U-Net via ONNX Runtime / PyTorch fallback)
    lesion_seg = run_lesion_segmentation(img_bgr, prefix)
    uncertainty["lesion_segmentation"] = lesion_seg

    elapsed_ms = round((time.time() - start) * 1000, 1)

    return {
        "predicted_grade": predicted_grade,
        "predicted_label": predicted_label,
        "class_probabilities": {
            DR_CLASSES[i]: round(probs[i], 4) for i in range(5)
        },
        "confidence": confidence,
        "referable_status": referable_status,
        "referral_rule": "ICDR Standard (Grades 0-1: Non-Referable, Grades 2-4: Referable)",
        "model_version": MODEL_VERSION if weights_loaded else f"{MODEL_VERSION} (untrained-weights)",
        "weights_loaded": weights_loaded,
        "processing_time_ms": elapsed_ms,
        "uncertainty": uncertainty,
        "explainability": {
            "gradcam_path": gradcam_path,
            "scorecam_path": None,  # Generated lazily on first view or PDF export
        },
    }
import os
import cv2
import numpy as np
import torch
import torch.nn as nn

try:
    import onnxruntime as ort
except ImportError:
    ort = None

UNET_WEIGHTS_PATH = os.path.abspath(
    os.path.join("..", "trained_models", "unet_idrid_lesions.pth")
)
UNET_ONNX_PATH = os.path.abspath(
    os.path.join("..", "trained_models", "unet_idrid_lesions.onnx")
)
OUTPUT_DIR = os.path.abspath(os.path.join("uploads", "xai"))
os.makedirs(OUTPUT_DIR, exist_ok=True)

# 4 IDRiD Lesion Classes: (code, label, BGR color, calibrated sigmoid threshold)
LESION_CLASSES = [
    ("MA", "Microaneurysms", (0, 0, 255), 0.20),   # Red
    ("HE", "Haemorrhages", (0, 165, 255), 0.30),   # Orange
    ("EX", "Hard Exudates", (0, 255, 255), 0.50),  # Yellow
    ("SE", "Soft Exudates", (255, 255, 0), 0.50),  # Cyan (calibrated to 0.50 per IDRiD eval)
]

_unet_cache = None
_unet_loaded = False
_ort_session = None


class DoubleConv(nn.Module):
    def __init__(self, in_c, out_c):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(in_c, out_c, 3, padding=1, bias=False),
            nn.BatchNorm2d(out_c),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_c, out_c, 3, padding=1, bias=False),
            nn.BatchNorm2d(out_c),
            nn.ReLU(inplace=True),
        )

    def forward(self, x):
        return self.net(x)


class LesionUNet(nn.Module):
    def __init__(self, in_channels=3, out_channels=4, base=32):
        super().__init__()
        self.enc1 = DoubleConv(in_channels, base)
        self.enc2 = DoubleConv(base, base * 2)
        self.enc3 = DoubleConv(base * 2, base * 4)
        self.enc4 = DoubleConv(base * 4, base * 8)
        self.pool = nn.MaxPool2d(2)
        self.bottleneck = DoubleConv(base * 8, base * 16)

        self.up4 = nn.ConvTranspose2d(base * 16, base * 8, 2, stride=2)
        self.dec4 = DoubleConv(base * 16, base * 8)
        self.up3 = nn.ConvTranspose2d(base * 8, base * 4, 2, stride=2)
        self.dec3 = DoubleConv(base * 8, base * 4)
        self.up2 = nn.ConvTranspose2d(base * 4, base * 2, 2, stride=2)
        self.dec2 = DoubleConv(base * 4, base * 2)
        self.up1 = nn.ConvTranspose2d(base * 2, base, 2, stride=2)
        self.dec1 = DoubleConv(base * 2, base)
        self.head = nn.Conv2d(base, out_channels, 1)

    def forward(self, x):
        e1 = self.enc1(x)
        e2 = self.enc2(self.pool(e1))
        e3 = self.enc3(self.pool(e2))
        e4 = self.enc4(self.pool(e3))
        b = self.bottleneck(self.pool(e4))
        d4 = self.dec4(torch.cat([self.up4(b), e4], dim=1))
        d3 = self.dec3(torch.cat([self.up3(d4), e3], dim=1))
        d2 = self.dec2(torch.cat([self.up2(d3), e2], dim=1))
        d1 = self.dec1(torch.cat([self.up1(d2), e1], dim=1))
        return self.head(d1)


def get_ort_session():
    global _ort_session
    if _ort_session is None and ort is not None and os.path.exists(UNET_ONNX_PATH):
        opts = ort.SessionOptions()
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        _ort_session = ort.InferenceSession(
            UNET_ONNX_PATH, sess_options=opts, providers=["CPUExecutionProvider"]
        )
    return _ort_session


def get_unet_model():
    global _unet_cache, _unet_loaded
    if _unet_cache is None:
        model = LesionUNet(in_channels=3, out_channels=4, base=32)
        if os.path.exists(UNET_WEIGHTS_PATH):
            state = torch.load(UNET_WEIGHTS_PATH, map_location="cpu", weights_only=True)
            model.load_state_dict(state)
            _unet_loaded = True
        else:
            _unet_loaded = False
        model.eval()
        _unet_cache = model
    return _unet_cache, _unet_loaded


def run_lesion_segmentation(
    img_bgr: np.ndarray,
    prefix: str,
    custom_thresholds: dict | None = None,
) -> dict:
    # Resize to 512x512 & apply LAB CLAHE (matches IDRiD training pipeline)
    resized = cv2.resize(img_bgr, (512, 512), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2LAB)
    l_c, a_c, b_c = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = cv2.merge((clahe.apply(l_c), a_c, b_c))
    rgb = cv2.cvtColor(enhanced, cv2.COLOR_LAB2RGB).astype(np.float32) / 255.0
    chw = rgb.transpose(2, 0, 1)[np.newaxis, ...]  # (1, 3, 512, 512)

    session = get_ort_session()
    if session is not None:
        logits = session.run(["logits"], {"input": chw})[0][0]
        probs = 1.0 / (1.0 + np.exp(-np.clip(logits, -30.0, 30.0)))
        loaded = True
        engine = "onnxruntime"
    else:
        model, loaded = get_unet_model()
        with torch.no_grad():
            probs = torch.sigmoid(model(torch.from_numpy(chw)))[0].cpu().numpy()
        engine = "pytorch"

    overlay = resized.copy()
    total_pixels = 512 * 512
    lesion_stats = {}
    ma_kernel = np.ones((3, 3), np.uint8)

    for idx, (code, label, bgr_color, default_thresh) in enumerate(LESION_CLASSES):
        thresh = (
            float(custom_thresholds[code])
            if custom_thresholds and code in custom_thresholds
            else default_thresh
        )
        raw_mask = probs[idx] > thresh
        pixel_count = int(raw_mask.sum())
        area_pct = round((pixel_count / total_pixels) * 100.0, 3)

        lesion_stats[code] = {
            "label": label,
            "area_pct": area_pct,
            "pixel_count": pixel_count,
            "threshold": thresh,
            "detected": bool(pixel_count >= 5),
        }

        if pixel_count > 0:
            vis_mask = (
                cv2.dilate(raw_mask.astype(np.uint8), ma_kernel, iterations=1).astype(bool)
                if code == "MA"
                else raw_mask
            )
            color_layer = np.zeros_like(overlay)
            color_layer[vis_mask] = bgr_color
            alpha = 0.65 if code == "MA" else 0.55
            overlay[vis_mask] = cv2.addWeighted(
                overlay[vis_mask], 1.0 - alpha, color_layer[vis_mask], alpha, 0
            )

    out_path = os.path.join(OUTPUT_DIR, f"{prefix}_lesions.png")
    cv2.imwrite(out_path, overlay)

    return {
        "weights_loaded": loaded,
        "engine": engine,
        "overlay_path": out_path,
        "lesions": lesion_stats,
    }
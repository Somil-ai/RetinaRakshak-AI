import os
import cv2
import numpy as np
import torch
import torch.nn as nn

UNET_WEIGHTS_PATH = os.path.abspath(
    os.path.join("..", "trained_models", "unet_idrid_lesions.pth")
)
OUTPUT_DIR = os.path.abspath(os.path.join("uploads", "xai"))
os.makedirs(OUTPUT_DIR, exist_ok=True)

# 4 IDRiD Lesion Classes & BGR Overlay Colors
LESION_CLASSES = [
    ("MA", "Microaneurysms", (0, 0, 255)),      # Red
    ("HE", "Haemorrhages", (0, 165, 255)),      # Orange
    ("EX", "Hard Exudates", (0, 255, 255)),     # Yellow
    ("SE", "Soft Exudates", (255, 255, 0)),     # Cyan
]

_unet_cache = None
_unet_loaded = False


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


def get_unet_model():
    global _unet_cache, _unet_loaded
    if _unet_cache is None:
        model = LesionUNet(in_channels=3, out_channels=4, base=32)
        if os.path.exists(UNET_WEIGHTS_PATH):
            state = torch.load(UNET_WEIGHTS_PATH, map_location="cpu")
            model.load_state_dict(state)
            _unet_loaded = True
        else:
            _unet_loaded = False
        model.eval()
        _unet_cache = model
    return _unet_cache, _unet_loaded


def run_lesion_segmentation(img_bgr: np.ndarray, prefix: str, threshold: float = 0.5) -> dict:
    model, loaded = get_unet_model()

    # Resize to 512x512 & apply LAB CLAHE (matches IDRiD training)
    resized = cv2.resize(img_bgr, (512, 512), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2LAB)
    l_c, a_c, b_c = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = cv2.merge((clahe.apply(l_c), a_c, b_c))
    rgb = cv2.cvtColor(enhanced, cv2.COLOR_LAB2RGB).astype(np.float32) / 255.0

    tensor = torch.from_numpy(rgb.transpose(2, 0, 1)).unsqueeze(0)

    with torch.no_grad():
        probs = torch.sigmoid(model(tensor))[0].cpu().numpy()  # (4, 512, 512)

    overlay = resized.copy()
    total_pixels = 512 * 512
    lesion_stats = {}

    for idx, (code, label, bgr_color) in enumerate(LESION_CLASSES):
        mask = probs[idx] > threshold
        area_pct = round(float(mask.sum() / total_pixels) * 100.0, 3)
        lesion_stats[code] = {
            "label": label,
            "area_pct": area_pct,
            "detected": bool(area_pct > 0.01),
        }
        if np.any(mask):
            color_layer = np.zeros_like(overlay)
            color_layer[mask] = bgr_color
            overlay[mask] = cv2.addWeighted(overlay[mask], 0.45, color_layer[mask], 0.55, 0)

    out_path = os.path.join(OUTPUT_DIR, f"{prefix}_lesions.png")
    cv2.imwrite(out_path, overlay)

    return {
        "weights_loaded": loaded,
        "overlay_path": out_path,
        "lesions": lesion_stats,
    }
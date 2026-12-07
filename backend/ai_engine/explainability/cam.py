import os
import cv2
import numpy as np
import torch
import torch.nn.functional as F

XAI_DIR = os.path.abspath(os.path.join("storage", "xai"))
os.makedirs(XAI_DIR, exist_ok=True)


def _overlay_heatmap(orig_bgr: np.ndarray, cam_2d: np.ndarray, alpha: float = 0.45) -> np.ndarray:
    h, w = orig_bgr.shape[:2]
    cam_resized = cv2.resize(cam_2d, (w, h))
    cam_uint8 = np.uint8(255 * np.clip(cam_resized, 0, 1))
    heatmap = cv2.applyColorMap(cam_uint8, cv2.COLORMAP_JET)
    return cv2.addWeighted(orig_bgr, 1.0 - alpha, heatmap, alpha, 0)


def generate_grad_cam(
    model, input_tensor: torch.Tensor, target_class: int, orig_bgr: np.ndarray, prefix: str
) -> str:
    """Computes Grad-CAM from EfficientNet-B3's final convolutional block."""
    model.eval()
    activations = {}
    gradients = {}

    target_layer = model.backbone.features[-1]

    def fwd_hook(_, __, output):
        activations["val"] = output.detach()

    def bwd_hook(_, __, grad_output):
        gradients["val"] = grad_output[0].detach()

    h1 = target_layer.register_forward_hook(fwd_hook)
    h2 = target_layer.register_full_backward_hook(bwd_hook)

    try:
        model.zero_grad()
        output = model(input_tensor)
        score = output[0, target_class]
        score.backward()

        acts = activations["val"][0]      # (C, H, W)
        grads = gradients["val"][0]       # (C, H, W)
        weights = grads.mean(dim=(1, 2))  # (C,)

        cam = torch.zeros(acts.shape[1:], dtype=torch.float32)
        for i, w in enumerate(weights):
            cam += w * acts[i]

        cam = F.relu(cam).cpu().numpy()
        if cam.max() > 0:
            cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
    finally:
        h1.remove()
        h2.remove()

    overlay = _overlay_heatmap(orig_bgr, cam)
    out_path = os.path.join(XAI_DIR, f"{prefix}_gradcam.png")
    cv2.imwrite(out_path, overlay)
    return out_path


def generate_score_cam(
    model, input_tensor: torch.Tensor, target_class: int, orig_bgr: np.ndarray, prefix: str, top_k: int = 16
) -> str:
    """
    Lightweight CPU-friendly Score-CAM using the top-K highest-energy feature maps
    from EfficientNet-B3's final convolutional block.
    """
    model.eval()
    activations = {}
    target_layer = model.backbone.features[-1]

    def fwd_hook(_, __, output):
        activations["val"] = output.detach()

    handle = target_layer.register_forward_hook(fwd_hook)
    try:
        with torch.no_grad():
            _ = model(input_tensor)
        acts = activations["val"][0]  # (C, H, W)
    finally:
        handle.remove()

    # Select top-K most active channels so CPU execution stays fast (<1s)
    channel_energies = acts.mean(dim=(1, 2))
    k = min(top_k, acts.shape[0])
    top_indices = torch.topk(channel_energies, k=k).indices

    _, _, in_h, in_w = input_tensor.shape
    cam = torch.zeros(acts.shape[1:], dtype=torch.float32)

    with torch.no_grad():
        for idx in top_indices:
            act_map = acts[idx]
            if act_map.max() <= act_map.min():
                continue
            norm_map = (act_map - act_map.min()) / (act_map.max() - act_map.min() + 1e-8)
            upsampled = F.interpolate(
                norm_map.unsqueeze(0).unsqueeze(0),
                size=(in_h, in_w),
                mode="bilinear",
                align_corners=False,
            )
            masked_input = input_tensor * upsampled
            score = F.softmax(model(masked_input), dim=1)[0, target_class].item()
            cam += score * act_map

    cam = F.relu(cam).cpu().numpy()
    if cam.max() > 0:
        cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)

    overlay = _overlay_heatmap(orig_bgr, cam)
    out_path = os.path.join(XAI_DIR, f"{prefix}_scorecam.png")
    cv2.imwrite(out_path, overlay)
    return out_path
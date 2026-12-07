import cv2
import numpy as np


def assess_image_quality(image_bgr: np.ndarray) -> dict:
    """
    Evaluates retinal fundus image quality for blur, exposure, contrast, and FOV.
    Computes sharpness on a normalized 512x512 cropped retinal region so black
    borders and varying camera resolutions do not distort the score.
    """
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape

    mask = gray > 10
    non_black = gray[mask]
    if non_black.size == 0:
        return {
            "quality_status": "Unacceptable",
            "blur_score": 0.0,
            "brightness": 0.0,
            "contrast": 0.0,
            "fov_ratio": 0.0,
            "warnings": ["Image appears completely dark or empty."],
            "recommendation": "Please capture and upload a valid retinal fundus image.",
        }

    # 1. Crop to retinal region & resize to 512x512 for consistent sharpness scoring
    coords = np.argwhere(mask)
    y0, x0 = coords.min(axis=0)
    y1, x1 = coords.max(axis=0) + 1
    cropped_gray = gray[y0:y1, x0:x1]
    norm_gray = cv2.resize(cropped_gray, (512, 512), interpolation=cv2.INTER_AREA)

    # Compute Laplacian variance only inside the retinal disc (exclude corner black pixels)
    lap = cv2.Laplacian(norm_gray, cv2.CV_64F)
    retinal_lap = lap[norm_gray > 10]
    blur_score = float(retinal_lap.var()) if retinal_lap.size > 0 else 0.0

    # 2. Brightness, Contrast & FOV
    brightness = float(np.mean(non_black))
    contrast = float(np.std(non_black))
    fov_ratio = float(non_black.size / (h * w))

    warnings = []
    if blur_score < 8.0:
        warnings.append("Severe blur detected; retinal vessels may not be clearly visible.")
    elif blur_score < 15.0:
        warnings.append("Mild blur detected; verify image focus.")

    if brightness < 40.0:
        warnings.append("Image is underexposed (too dark).")
    elif brightness > 215.0:
        warnings.append("Image is overexposed (glare or excessive brightness).")

    if contrast < 18.0:
        warnings.append("Low contrast detected; subtle lesions may be obscured.")

    if fov_ratio < 0.25:
        warnings.append("Incomplete retinal field of view detected.")

    if blur_score < 8.0 or brightness < 30.0 or brightness > 225.0 or fov_ratio < 0.20:
        status = "Unacceptable"
        recommendation = "Image quality is insufficient. Please recapture or upload a clearer fundus image."
    elif warnings:
        status = "Needs Review"
        recommendation = "Minor quality issues detected. You may proceed, but clinician verification is advised."
    else:
        status = "Acceptable"
        recommendation = "Image meets technical quality checks for AI screening."

    return {
        "quality_status": status,
        "blur_score": round(blur_score, 2),
        "brightness": round(brightness, 2),
        "contrast": round(contrast, 2),
        "fov_ratio": round(fov_ratio, 3),
        "warnings": warnings,
        "recommendation": recommendation,
    }
import cv2
import numpy as np


def crop_black_borders(image_bgr: np.ndarray, tol: int = 10) -> np.ndarray:
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    mask = gray > tol
    if not np.any(mask):
        return image_bgr
    coords = np.argwhere(mask)
    y0, x0 = coords.min(axis=0)
    y1, x1 = coords.max(axis=0) + 1
    return image_bgr[y0:y1, x0:x1]


def preprocess_fundus_image(image_bgr: np.ndarray, size: int = 512) -> np.ndarray:
    cropped = crop_black_borders(image_bgr)
    resized = cv2.resize(cropped, (size, size), interpolation=cv2.INTER_AREA)

    # Apply CLAHE on L-channel in LAB color space for uneven illumination
    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_enhanced = clahe.apply(l_chan)
    enhanced = cv2.merge((l_enhanced, a_chan, b_chan))
    return cv2.cvtColor(enhanced, cv2.COLOR_LAB2BGR)
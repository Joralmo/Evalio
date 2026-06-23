from __future__ import annotations

from typing import Any

import cv2
import numpy as np


DEFAULT_BUBBLE_CROP_SIZE = 32
DEFAULT_BUBBLE_CROP_RADIUS_SCALE = 1.65


def extract_square_patch(
    image: np.ndarray,
    *,
    center_x: float,
    center_y: float,
    radius: float,
) -> np.ndarray:
    pad = max(2, int(round(radius)))
    x0 = max(0, int(round(center_x)) - pad)
    y0 = max(0, int(round(center_y)) - pad)
    x1 = min(image.shape[1], int(round(center_x)) + pad)
    y1 = min(image.shape[0], int(round(center_y)) + pad)
    if x1 <= x0 or y1 <= y0:
        return np.zeros((0, 0), dtype=image.dtype)
    return image[y0:y1, x0:x1]


def normalize_document_lighting(image: np.ndarray) -> np.ndarray:
    if image.size == 0:
        return image
    blurred = cv2.GaussianBlur(image, (0, 0), sigmaX=18, sigmaY=18)
    safe_blurred = np.maximum(blurred, 1)
    normalized = cv2.divide(image, safe_blurred, scale=255)
    return cv2.normalize(normalized, None, 0, 255, cv2.NORM_MINMAX)


def prepare_bubble_crop(
    *,
    warped_gray: np.ndarray,
    measurement: Any,
    input_size: int = DEFAULT_BUBBLE_CROP_SIZE,
    radius_scale: float = DEFAULT_BUBBLE_CROP_RADIUS_SCALE,
) -> np.ndarray:
    patch = extract_square_patch(
        warped_gray,
        center_x=float(getattr(measurement, "center_x", 0.0) or 0.0),
        center_y=float(getattr(measurement, "center_y", 0.0) or 0.0),
        radius=max(
            3.0,
            float(getattr(measurement, "radius", 0.0) or 0.0) * float(radius_scale),
        ),
    )
    if patch.size == 0:
        return np.full((input_size, input_size), 255, dtype=np.uint8)

    normalized = normalize_document_lighting(patch)
    interpolation = (
        cv2.INTER_AREA
        if normalized.shape[0] >= input_size and normalized.shape[1] >= input_size
        else cv2.INTER_CUBIC
    )
    resized = cv2.resize(
        normalized,
        (int(input_size), int(input_size)),
        interpolation=interpolation,
    )
    return resized.astype(np.uint8)

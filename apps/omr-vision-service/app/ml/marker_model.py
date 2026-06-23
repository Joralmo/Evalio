from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .gaussian_model import GaussianFeatureModel, GaussianPrediction


MARKER_FEATURE_NAMES = [
    "dark_ratio",
    "largest_area_ratio",
    "fill_ratio",
    "aspect_ratio",
    "centroid_offset_x",
    "centroid_offset_y",
    "template_is_standard",
    "template_is_simulacro_v1",
    "template_is_simulacro_v2",
]


@dataclass(frozen=True)
class MarkerLocalizationResult:
    center_x: float
    center_y: float
    confidence: float
    source: str


class MarkerPatchModel:
    def __init__(
        self,
        *,
        gaussian_model: GaussianFeatureModel,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        self.gaussian_model = gaussian_model
        self.metadata = metadata or {}

    @classmethod
    def from_json_file(cls, path: str | Path) -> "MarkerPatchModel":
        gaussian_model = GaussianFeatureModel.from_json_file(path)
        return cls(
            gaussian_model=gaussian_model,
            metadata=gaussian_model.training_summary,
        )

    @classmethod
    def train(
        cls,
        *,
        samples: list[tuple[list[float], str]],
        training_summary: dict[str, Any] | None = None,
    ) -> "MarkerPatchModel":
        gaussian_model = GaussianFeatureModel.train(
            model_type="marker_patch_classifier",
            version="marker-patch-gaussian/v1",
            feature_names=MARKER_FEATURE_NAMES,
            samples=samples,
            training_summary=training_summary,
        )
        return cls(gaussian_model=gaussian_model, metadata=training_summary)

    @property
    def version(self) -> str:
        return self.gaussian_model.version

    def save(self, path: str | Path) -> None:
        self.gaussian_model.save(path)

    def predict(self, feature_values: list[float]) -> GaussianPrediction:
        return self.gaussian_model.predict(feature_values)


def build_marker_feature_vector(*, patch_gray: np.ndarray, template_type: str) -> list[float]:
    if patch_gray.size == 0:
        return [0.0 for _ in MARKER_FEATURE_NAMES]

    blur = cv2.GaussianBlur(patch_gray, (5, 5), 0)
    _, binary = cv2.threshold(
        blur,
        0,
        255,
        cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU,
    )
    dark_ratio = float((binary > 0).mean())
    contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    largest_area_ratio = 0.0
    fill_ratio = 0.0
    aspect_ratio = 0.0
    centroid_offset_x = 0.0
    centroid_offset_y = 0.0

    if contours:
        contour = max(contours, key=cv2.contourArea)
        area = float(cv2.contourArea(contour))
        largest_area_ratio = area / max(float(patch_gray.shape[0] * patch_gray.shape[1]), 1.0)
        x, y, w, h = cv2.boundingRect(contour)
        aspect_ratio = float(w / max(h, 1))
        fill_ratio = area / max(float(w * h), 1.0)
        centroid_offset_x = ((x + w / 2) / max(float(patch_gray.shape[1]), 1.0)) - 0.5
        centroid_offset_y = ((y + h / 2) / max(float(patch_gray.shape[0]), 1.0)) - 0.5

    normalized_template_type = str(template_type or "STANDARD_V1").strip().upper()
    return [
        dark_ratio,
        largest_area_ratio,
        fill_ratio,
        aspect_ratio,
        centroid_offset_x,
        centroid_offset_y,
        1.0 if normalized_template_type == "STANDARD_V1" else 0.0,
        1.0 if normalized_template_type == "SIMULACRO_ICFES_V1" else 0.0,
        1.0 if normalized_template_type == "SIMULACRO_ICFES_V2_VERTICAL" else 0.0,
    ]

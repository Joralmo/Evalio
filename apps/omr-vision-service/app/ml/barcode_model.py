from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .gaussian_model import GaussianFeatureModel, GaussianPrediction


BARCODE_FEATURE_NAMES = [
    "dark_ratio",
    "column_mean",
    "column_std",
    "transition_density",
    "peak_ratio",
    "run_count_norm",
    "aspect_ratio",
    "template_is_standard",
    "template_is_simulacro_v1",
    "template_is_simulacro_v2",
]


@dataclass(frozen=True)
class BarcodeLocalizationResult:
    x0: int
    y0: int
    x1: int
    y1: int
    confidence: float
    source: str


class BarcodeWindowModel:
    def __init__(
        self,
        *,
        gaussian_model: GaussianFeatureModel,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        self.gaussian_model = gaussian_model
        self.metadata = metadata or {}

    @classmethod
    def from_json_file(cls, path: str | Path) -> "BarcodeWindowModel":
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
    ) -> "BarcodeWindowModel":
        gaussian_model = GaussianFeatureModel.train(
            model_type="barcode_window_classifier",
            version="barcode-window-gaussian/v1",
            feature_names=BARCODE_FEATURE_NAMES,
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


def build_barcode_feature_vector(*, roi_gray: np.ndarray, template_type: str) -> list[float]:
    if roi_gray.size == 0:
        return [0.0 for _ in BARCODE_FEATURE_NAMES]

    blur = cv2.GaussianBlur(roi_gray, (5, 5), 0)
    _, binary = cv2.threshold(
        blur,
        0,
        255,
        cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU,
    )
    dark_ratio = float((binary > 0).mean())
    column_dark_ratio = (binary > 0).mean(axis=0).astype(np.float32)
    transitions = np.abs(np.diff((column_dark_ratio > max(0.18, float(column_dark_ratio.mean()) * 0.75)).astype(np.int8)))
    normalized_template_type = str(template_type or "STANDARD_V1").strip().upper()
    run_count = float(np.count_nonzero(transitions))
    peak_ratio = float(column_dark_ratio.max()) if column_dark_ratio.size else 0.0
    aspect_ratio = float(roi_gray.shape[1] / max(roi_gray.shape[0], 1))
    return [
        dark_ratio,
        float(column_dark_ratio.mean()) if column_dark_ratio.size else 0.0,
        float(column_dark_ratio.std()) if column_dark_ratio.size else 0.0,
        run_count / max(float(column_dark_ratio.size), 1.0),
        peak_ratio,
        run_count / max(aspect_ratio * 10.0, 1.0),
        aspect_ratio,
        1.0 if normalized_template_type == "STANDARD_V1" else 0.0,
        1.0 if normalized_template_type == "SIMULACRO_ICFES_V1" else 0.0,
        1.0 if normalized_template_type == "SIMULACRO_ICFES_V2_VERTICAL" else 0.0,
    ]

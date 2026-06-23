from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
from typing import Any

import numpy as np

from .bubble_micro_cnn import BubbleMicroCnnModel, BubbleMicroCnnPrediction
from .gaussian_model import GaussianFeatureModel, GaussianPrediction


BUBBLE_FEATURE_NAMES = [
    "score",
    "core_dark_ratio",
    "inner_dark_ratio",
    "center_darkness",
    "ring_dark_ratio",
    "halo_dark_ratio",
    "raw_inner_darkness",
    "template_is_standard",
    "template_is_simulacro_v1",
    "template_is_simulacro_v2",
]


@dataclass(frozen=True)
class BubbleClassificationResult:
    label: str
    confidence: float
    probabilities: dict[str, float]


class BubbleFillModel:
    def __init__(
        self,
        *,
        gaussian_model: GaussianFeatureModel | None = None,
        micro_cnn_model: BubbleMicroCnnModel | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        if gaussian_model is None and micro_cnn_model is None:
            raise ValueError("BubbleFillModel requiere un backend válido.")
        self.gaussian_model = gaussian_model
        self.micro_cnn_model = micro_cnn_model
        self.metadata = metadata or {}

    @classmethod
    def from_json_file(cls, path: str | Path) -> "BubbleFillModel":
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
        model_type = str(raw.get("modelType", "") or "").strip()
        if model_type == "bubble_fill_micro_cnn":
            micro_cnn_model = BubbleMicroCnnModel.from_json_file(path)
            return cls(
                micro_cnn_model=micro_cnn_model,
                metadata=micro_cnn_model.training_summary,
            )
        gaussian_model = GaussianFeatureModel.from_json_file(path)
        return cls(gaussian_model=gaussian_model, metadata=gaussian_model.training_summary)

    @classmethod
    def train(
        cls,
        *,
        samples: list[tuple[list[float], str]],
        training_summary: dict[str, Any] | None = None,
    ) -> "BubbleFillModel":
        gaussian_model = GaussianFeatureModel.train(
            model_type="bubble_fill_classifier",
            version="bubble-fill-gaussian/v1",
            feature_names=BUBBLE_FEATURE_NAMES,
            samples=samples,
            training_summary=training_summary,
        )
        return cls(gaussian_model=gaussian_model, metadata=training_summary)

    @classmethod
    def train_micro_cnn(
        cls,
        *,
        samples: list[tuple[np.ndarray, str]],
        input_size: int = 32,
        epochs: int = 18,
        batch_size: int = 24,
        learning_rate: float = 0.003,
        weight_decay: float = 0.0001,
        seed: int = 17,
        training_summary: dict[str, Any] | None = None,
    ) -> "BubbleFillModel":
        micro_cnn_model = BubbleMicroCnnModel.train(
            samples=samples,
            input_size=input_size,
            epochs=epochs,
            batch_size=batch_size,
            learning_rate=learning_rate,
            weight_decay=weight_decay,
            seed=seed,
            training_summary=training_summary,
        )
        return cls(micro_cnn_model=micro_cnn_model, metadata=micro_cnn_model.training_summary)

    def save(self, path: str | Path) -> None:
        if self.micro_cnn_model is not None:
            self.micro_cnn_model.save(path)
            return
        if self.gaussian_model is None:
            raise ValueError("No hay backend de burbujas para guardar.")
        self.gaussian_model.save(path)

    @property
    def version(self) -> str:
        if self.micro_cnn_model is not None:
            return self.micro_cnn_model.version
        if self.gaussian_model is None:
            raise ValueError("No hay backend de burbujas cargado.")
        return self.gaussian_model.version

    @property
    def backend(self) -> str:
        if self.micro_cnn_model is not None:
            return "micro_cnn"
        return "gaussian"

    @property
    def input_size(self) -> int:
        if self.micro_cnn_model is not None:
            return int(self.micro_cnn_model.input_size)
        return 32

    def predict(self, feature_values: list[float]) -> BubbleClassificationResult:
        if self.gaussian_model is None:
            raise ValueError("Este modelo de burbujas requiere recortes directos, no features manuales.")
        prediction: GaussianPrediction = self.gaussian_model.predict(feature_values)
        return BubbleClassificationResult(
            label=prediction.label,
            confidence=prediction.confidence,
            probabilities=prediction.probabilities,
        )

    def predict_crop(self, crop_gray: np.ndarray) -> BubbleClassificationResult:
        if self.micro_cnn_model is None:
            raise ValueError("Este modelo de burbujas no soporta inferencia por crop directo.")
        prediction: BubbleMicroCnnPrediction = self.micro_cnn_model.predict(crop_gray)
        return BubbleClassificationResult(
            label=prediction.label,
            confidence=prediction.confidence,
            probabilities=prediction.probabilities,
        )


def build_bubble_feature_vector(*, measurement: Any, template_type: str) -> list[float]:
    normalized_template_type = str(template_type or "STANDARD_V1").strip().upper()
    return [
        float(getattr(measurement, "score", 0.0) or 0.0),
        float(getattr(measurement, "core_dark_ratio", 0.0) or 0.0),
        float(getattr(measurement, "inner_dark_ratio", 0.0) or 0.0),
        float(getattr(measurement, "center_darkness", 0.0) or 0.0),
        float(getattr(measurement, "ring_dark_ratio", 0.0) or 0.0),
        float(getattr(measurement, "halo_dark_ratio", 0.0) or 0.0),
        float(getattr(measurement, "raw_inner_darkness", 0.0) or 0.0),
        1.0 if normalized_template_type == "STANDARD_V1" else 0.0,
        1.0 if normalized_template_type == "SIMULACRO_ICFES_V1" else 0.0,
        1.0 if normalized_template_type == "SIMULACRO_ICFES_V2_VERTICAL" else 0.0,
    ]

from __future__ import annotations

from dataclasses import dataclass
import json
import math
from pathlib import Path
from typing import Any

import numpy as np


EPSILON = 1e-6


@dataclass(frozen=True)
class GaussianPrediction:
    label: str
    confidence: float
    probabilities: dict[str, float]


@dataclass(frozen=True)
class GaussianClassStats:
    count: int
    mean: np.ndarray
    variance: np.ndarray
    prior: float


class GaussianFeatureModel:
    def __init__(
        self,
        *,
        model_type: str,
        version: str,
        feature_names: list[str],
        class_order: list[str],
        feature_mean: np.ndarray,
        feature_std: np.ndarray,
        class_stats: dict[str, GaussianClassStats],
        training_summary: dict[str, Any] | None = None,
    ) -> None:
        self.model_type = model_type
        self.version = version
        self.feature_names = feature_names
        self.class_order = class_order
        self.feature_mean = feature_mean.astype(np.float32)
        self.feature_std = np.maximum(feature_std.astype(np.float32), EPSILON)
        self.class_stats = class_stats
        self.training_summary = training_summary or {}

    @classmethod
    def train(
        cls,
        *,
        model_type: str,
        version: str,
        feature_names: list[str],
        samples: list[tuple[list[float], str]],
        training_summary: dict[str, Any] | None = None,
    ) -> "GaussianFeatureModel":
        if not samples:
            raise ValueError("No hay muestras suficientes para entrenar el modelo.")

        feature_matrix = np.array([row for row, _label in samples], dtype=np.float32)
        labels = [label for _row, label in samples]
        feature_mean = feature_matrix.mean(axis=0)
        feature_std = np.maximum(feature_matrix.std(axis=0), EPSILON)
        normalized = (feature_matrix - feature_mean) / feature_std
        class_order = sorted({label for label in labels})
        class_stats: dict[str, GaussianClassStats] = {}

        for label in class_order:
            label_mask = np.array([item == label for item in labels], dtype=bool)
            class_features = normalized[label_mask]
            if class_features.size == 0:
                continue
            class_stats[label] = GaussianClassStats(
                count=int(class_features.shape[0]),
                mean=class_features.mean(axis=0).astype(np.float32),
                variance=np.maximum(class_features.var(axis=0), 0.05).astype(np.float32),
                prior=float(class_features.shape[0] / feature_matrix.shape[0]),
            )

        return cls(
            model_type=model_type,
            version=version,
            feature_names=feature_names,
            class_order=class_order,
            feature_mean=feature_mean,
            feature_std=feature_std,
            class_stats=class_stats,
            training_summary=training_summary,
        )

    @classmethod
    def from_json_file(cls, path: str | Path) -> "GaussianFeatureModel":
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
        class_stats: dict[str, GaussianClassStats] = {}
        raw_stats = raw.get("classStats", {})
        if not isinstance(raw_stats, dict):
            raise ValueError("classStats inválido en el modelo gaussian.")

        for label, entry in raw_stats.items():
            if not isinstance(entry, dict):
                continue
            class_stats[str(label)] = GaussianClassStats(
                count=int(entry.get("count", 0) or 0),
                mean=np.array(entry.get("mean", []), dtype=np.float32),
                variance=np.maximum(
                    np.array(entry.get("variance", []), dtype=np.float32),
                    EPSILON,
                ),
                prior=float(entry.get("prior", 0.0) or 0.0),
            )

        return cls(
            model_type=str(raw.get("modelType", "") or "").strip(),
            version=str(raw.get("version", "") or "").strip(),
            feature_names=[
                str(item)
                for item in raw.get("featureNames", [])
                if str(item).strip()
            ],
            class_order=[
                str(item)
                for item in raw.get("classOrder", [])
                if str(item).strip()
            ],
            feature_mean=np.array(raw.get("featureMean", []), dtype=np.float32),
            feature_std=np.array(raw.get("featureStd", []), dtype=np.float32),
            class_stats=class_stats,
            training_summary=raw.get("trainingSummary", {}),
        )

    def to_json(self) -> dict[str, Any]:
        return {
            "modelType": self.model_type,
            "version": self.version,
            "featureNames": list(self.feature_names),
            "classOrder": list(self.class_order),
            "featureMean": [round(float(value), 8) for value in self.feature_mean.tolist()],
            "featureStd": [round(float(value), 8) for value in self.feature_std.tolist()],
            "classStats": {
                label: {
                    "count": stats.count,
                    "mean": [round(float(value), 8) for value in stats.mean.tolist()],
                    "variance": [round(float(value), 8) for value in stats.variance.tolist()],
                    "prior": round(float(stats.prior), 8),
                }
                for label, stats in self.class_stats.items()
            },
            "trainingSummary": self.training_summary,
        }

    def save(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(self.to_json(), ensure_ascii=False, indent=2), encoding="utf-8")

    def predict(self, feature_values: list[float] | np.ndarray) -> GaussianPrediction:
        vector = np.array(feature_values, dtype=np.float32)
        if vector.shape[0] != len(self.feature_names):
            raise ValueError("El tamaño del vector no coincide con el modelo gaussian.")

        normalized = (vector - self.feature_mean) / self.feature_std
        raw_scores: dict[str, float] = {}

        for label in self.class_order:
            stats = self.class_stats.get(label)
            if stats is None:
                continue
            variance = np.maximum(stats.variance, EPSILON)
            centered = normalized - stats.mean
            log_likelihood = float(
                -0.5 * np.sum((centered * centered) / variance + np.log(variance))
            )
            raw_scores[label] = log_likelihood + math.log(max(stats.prior, EPSILON))

        if not raw_scores:
            raise ValueError("El modelo gaussian no tiene clases válidas para inferencia.")

        max_score = max(raw_scores.values())
        exp_scores = {label: math.exp(score - max_score) for label, score in raw_scores.items()}
        total = sum(exp_scores.values()) or 1.0
        probabilities = {
            label: float(score / total)
            for label, score in exp_scores.items()
        }
        best_label, best_probability = max(probabilities.items(), key=lambda item: item[1])
        return GaussianPrediction(
            label=best_label,
            confidence=float(best_probability),
            probabilities=probabilities,
        )

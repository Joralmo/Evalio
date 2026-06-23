from __future__ import annotations

import sys
from pathlib import Path
import tempfile
import unittest

import cv2
import numpy as np


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.ml.bubble_model import BubbleFillModel  # noqa: E402


class BubbleMicroCnnTest(unittest.TestCase):
    def test_micro_cnn_trains_roundtrips_and_predicts_three_states(self) -> None:
        samples: list[tuple[np.ndarray, str]] = []
        for index in range(18):
            samples.append((build_empty_crop(index), "empty"))
            samples.append((build_filled_crop(index), "filled"))
            samples.append((build_uncertain_crop(index), "uncertain"))

        model = BubbleFillModel.train_micro_cnn(
            samples=samples,
            input_size=32,
            epochs=20,
            batch_size=12,
            learning_rate=0.0035,
            weight_decay=0.00005,
            seed=11,
            training_summary={"source": "unit_test"},
        )

        self.assertEqual(model.backend, "micro_cnn")
        self.assertEqual(model.version, "bubble-fill-micro-cnn/v1")

        with tempfile.TemporaryDirectory(prefix="bubble-micro-cnn-") as temp_dir:
            model_path = Path(temp_dir) / "bubble-micro-cnn.json"
            model.save(model_path)
            reloaded = BubbleFillModel.from_json_file(model_path)

        empty_prediction = reloaded.predict_crop(build_empty_crop(31))
        filled_prediction = reloaded.predict_crop(build_filled_crop(31))
        uncertain_prediction = reloaded.predict_crop(build_uncertain_crop(31))

        self.assertEqual(empty_prediction.label, "empty")
        self.assertEqual(filled_prediction.label, "filled")
        self.assertEqual(uncertain_prediction.label, "uncertain")
        self.assertGreater(empty_prediction.confidence, 0.7)
        self.assertGreater(filled_prediction.confidence, 0.7)
        self.assertGreater(uncertain_prediction.confidence, 0.55)


def build_empty_crop(index: int) -> np.ndarray:
    canvas = np.full((32, 32), 240, dtype=np.uint8)
    center = (16 + ((index % 3) - 1), 16 + (((index // 3) % 3) - 1))
    cv2.circle(canvas, center, 10, 178, 1, lineType=cv2.LINE_AA)
    cv2.circle(canvas, center, 7, 210, 1, lineType=cv2.LINE_AA)
    return apply_variation(canvas, index)


def build_filled_crop(index: int) -> np.ndarray:
    canvas = build_empty_crop(index)
    center = (16 + ((index % 3) - 1), 16 + (((index // 3) % 3) - 1))
    cv2.circle(canvas, center, 7, 58, -1, lineType=cv2.LINE_AA)
    cv2.circle(canvas, (center[0] - 1, center[1] - 1), 4, 84, -1, lineType=cv2.LINE_AA)
    return apply_variation(canvas, index + 97)


def build_uncertain_crop(index: int) -> np.ndarray:
    canvas = build_empty_crop(index)
    center = (16 + ((index % 3) - 1), 16 + (((index // 3) % 3) - 1))
    cv2.line(
        canvas,
        (center[0] - 7, center[1] - 7),
        (center[0] + 7, center[1] + 7),
        72,
        2,
        lineType=cv2.LINE_AA,
    )
    cv2.line(
        canvas,
        (center[0] + 7, center[1] - 7),
        (center[0] - 7, center[1] + 7),
        72,
        2,
        lineType=cv2.LINE_AA,
    )
    cv2.circle(canvas, center, 4, 120, -1, lineType=cv2.LINE_AA)
    return apply_variation(canvas, index + 211)


def apply_variation(image: np.ndarray, index: int) -> np.ndarray:
    varied = image.astype(np.float32)
    if index % 2 == 0:
        varied = cv2.GaussianBlur(varied, (0, 0), sigmaX=0.5 + (index % 5) * 0.12)
    gradient = np.linspace(0.94, 1.06, varied.shape[1], dtype=np.float32)
    if index % 3 == 0:
        varied *= gradient[None, :]
    noise = np.sin(
        np.arange(varied.size, dtype=np.float32).reshape(varied.shape) * (0.025 + (index % 4) * 0.004)
    )
    varied += noise * (2.5 + (index % 5))
    return np.clip(varied, 0, 255).astype(np.uint8)


if __name__ == "__main__":
    unittest.main()

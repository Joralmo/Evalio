from __future__ import annotations

import sys
from pathlib import Path
import unittest

import numpy as np


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.ml.bubble_model import BubbleClassificationResult  # noqa: E402
from app.omr.analyzer import (  # noqa: E402
    BubbleMeasurement,
    build_detection_payload_classic,
    classify_question_with_bubble_model,
)
from app.omr.template import build_template  # noqa: E402


class QuestionResolutionTest(unittest.TestCase):
    def test_classic_marks_ad_question_as_multiple_with_independent_activation(self) -> None:
        template = build_template(1, 4, template_type="STANDARD_V1")
        measurements = [
            measurement_for_option(template, "A", score=0.16, inner=0.055, center=0.05, raw=0.26),
            measurement_for_option(template, "B", score=0.01, inner=0.001, center=0.004, raw=0.06),
            measurement_for_option(template, "C", score=0.03, inner=0.004, center=0.006, raw=0.07),
            measurement_for_option(template, "D", score=0.15, inner=0.051, center=0.048, raw=0.24),
        ]

        payload = build_detection_payload_classic(
            measurements_by_question={1: measurements},
            template=template,
        )

        answer = payload["answers"][0]
        self.assertEqual(answer["state"], "multiple")
        self.assertEqual(answer["selectedOption"], "A")
        self.assertEqual(answer["selectedOptions"], ["A", "D"])
        self.assertEqual(payload["multipleCount"], 1)
        self.assertEqual(payload["detectedCount"], 0)
        self.assertEqual(payload["blankCount"], 0)
        self.assertGreaterEqual(answer["confidence"], 0.6)

    def test_hybrid_marks_ah_question_as_multiple_without_gap_check(self) -> None:
        template = build_template(1, 8, template_type="STANDARD_V1")
        measurements = [
            measurement_for_option(template, option, score=0.1 + index * 0.01)
            for index, option in enumerate(["A", "B", "C", "D", "E", "F", "G", "H"])
        ]
        bubble_model = StubBubbleModel(
            [
                {"filled": 0.66, "uncertain": 0.18, "empty": 0.16},
                {"filled": 0.08, "uncertain": 0.12, "empty": 0.8},
                {"filled": 0.06, "uncertain": 0.11, "empty": 0.83},
                {"filled": 0.05, "uncertain": 0.1, "empty": 0.85},
                {"filled": 0.04, "uncertain": 0.09, "empty": 0.87},
                {"filled": 0.03, "uncertain": 0.08, "empty": 0.89},
                {"filled": 0.05, "uncertain": 0.09, "empty": 0.86},
                {"filled": 0.73, "uncertain": 0.14, "empty": 0.13},
            ]
        )

        answer = classify_question_with_bubble_model(
            measurements=measurements,
            template=template,
            bubble_model=bubble_model,
            classic_answer={
                "state": "filled",
                "selectedOption": "H",
                "confidence": 0.93,
            },
        )

        self.assertEqual(answer["state"], "multiple")
        self.assertEqual(answer["selectedOption"], "H")
        self.assertEqual(answer["selectedOptions"], ["H", "A"])
        self.assertEqual(answer["decisionSource"], "model")
        self.assertGreaterEqual(answer["confidence"], 0.6)

    def test_hybrid_keeps_single_mark_filled_when_only_one_option_crosses_threshold(self) -> None:
        template = build_template(1, 8, template_type="STANDARD_V1")
        measurements = [
            measurement_for_option(template, option, score=0.09 + index * 0.01)
            for index, option in enumerate(["A", "B", "C", "D", "E", "F", "G", "H"])
        ]
        bubble_model = StubBubbleModel(
            [
                {"filled": 0.78, "uncertain": 0.12, "empty": 0.1},
                {"filled": 0.07, "uncertain": 0.14, "empty": 0.79},
                {"filled": 0.55, "uncertain": 0.2, "empty": 0.25},
                {"filled": 0.04, "uncertain": 0.08, "empty": 0.88},
                {"filled": 0.03, "uncertain": 0.08, "empty": 0.89},
                {"filled": 0.02, "uncertain": 0.06, "empty": 0.92},
                {"filled": 0.02, "uncertain": 0.06, "empty": 0.92},
                {"filled": 0.01, "uncertain": 0.05, "empty": 0.94},
            ]
        )

        answer = classify_question_with_bubble_model(
            measurements=measurements,
            template=template,
            bubble_model=bubble_model,
            classic_answer={
                "state": "blank",
                "selectedOption": None,
                "confidence": 0.0,
            },
        )

        self.assertEqual(answer["state"], "filled")
        self.assertEqual(answer["selectedOption"], "A")
        self.assertEqual(answer["selectedOptions"], ["A"])
        self.assertEqual(answer["decisionSource"], "model")

    def test_hybrid_uses_crop_prediction_for_micro_cnn_backend(self) -> None:
        template = build_template(1, 4, template_type="STANDARD_V1")
        measurements = [
            measurement_for_option(template, option, score=0.08 + index * 0.01)
            for index, option in enumerate(["A", "B", "C", "D"])
        ]
        warped_gray = np.full((320, 320), 255, dtype=np.uint8)
        bubble_model = StubCropBubbleModel(
            [
                {"filled": 0.82, "uncertain": 0.1, "empty": 0.08},
                {"filled": 0.09, "uncertain": 0.08, "empty": 0.83},
                {"filled": 0.07, "uncertain": 0.12, "empty": 0.81},
                {"filled": 0.06, "uncertain": 0.09, "empty": 0.85},
            ]
        )

        answer = classify_question_with_bubble_model(
            measurements=measurements,
            warped_gray=warped_gray,
            template=template,
            bubble_model=bubble_model,
            classic_answer={
                "state": "blank",
                "selectedOption": None,
                "confidence": 0.0,
            },
        )

        self.assertEqual(answer["state"], "filled")
        self.assertEqual(answer["selectedOption"], "A")
        self.assertEqual(answer["decisionSource"], "model")
        self.assertEqual(bubble_model.crop_calls, 4)
        self.assertEqual(bubble_model.feature_calls, 0)
        self.assertEqual(bubble_model.seen_shapes, [(32, 32)] * 4)


class StubBubbleModel:
    def __init__(self, probabilities: list[dict[str, float]]) -> None:
        self._probabilities = list(probabilities)
        self._index = 0

    def predict(self, _feature_values: list[float]) -> BubbleClassificationResult:
        probabilities = self._probabilities[self._index]
        self._index += 1
        label = max(probabilities.items(), key=lambda item: item[1])[0]
        return BubbleClassificationResult(
            label=label,
            confidence=float(probabilities[label]),
            probabilities=probabilities,
        )


class StubCropBubbleModel:
    backend = "micro_cnn"
    input_size = 32

    def __init__(self, probabilities: list[dict[str, float]]) -> None:
        self._probabilities = list(probabilities)
        self._index = 0
        self.crop_calls = 0
        self.feature_calls = 0
        self.seen_shapes: list[tuple[int, int]] = []

    def predict(self, _feature_values: list[float]) -> BubbleClassificationResult:
        self.feature_calls += 1
        raise AssertionError("El backend micro_cnn no debe usar predict(feature_values).")

    def predict_crop(self, crop_gray: np.ndarray) -> BubbleClassificationResult:
        self.crop_calls += 1
        self.seen_shapes.append((int(crop_gray.shape[0]), int(crop_gray.shape[1])))
        probabilities = self._probabilities[self._index]
        self._index += 1
        label = max(probabilities.items(), key=lambda item: item[1])[0]
        return BubbleClassificationResult(
            label=label,
            confidence=float(probabilities[label]),
            probabilities=probabilities,
        )


def measurement_for_option(
    template,
    option: str,
    *,
    score: float,
    inner: float = 0.0,
    center: float = 0.0,
    raw: float = 0.0,
) -> BubbleMeasurement:
    bubble = next(
        item
        for item in template.bubbles
        if item.question_number == 1 and item.option == option
    )
    return BubbleMeasurement(
        bubble=bubble,
        center_x=bubble.x,
        center_y=bubble.y,
        radius=bubble.radius,
        score=score,
        core_dark_ratio=center,
        inner_dark_ratio=inner,
        center_darkness=center,
        ring_dark_ratio=0.0,
        halo_dark_ratio=0.0,
        raw_inner_darkness=raw,
    )


if __name__ == "__main__":
    unittest.main()

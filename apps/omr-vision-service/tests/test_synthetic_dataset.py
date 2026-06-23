from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path
import random
import unittest

import numpy as np


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.synthetic_dataset import (  # noqa: E402
    AugmentationConfig,
    SyntheticSheet,
    apply_augmentation,
    build_augmentation_config,
    generate_dataset,
    render_sheet,
)
from app.omr.template import build_template  # noqa: E402
from app.schemas import ExamSessionConfigEntry  # noqa: E402


class SyntheticDatasetTest(unittest.TestCase):
    def test_apply_augmentation_enables_extreme_effects_and_keeps_shape(self) -> None:
        rng = random.Random(13)
        template = build_template(4, 4, template_type="STANDARD_V1")
        sheet = SyntheticSheet(
            sample_id="sample_0001",
            sheet_id="STD-SHEET-0001",
            barcode_value="STD-SHEET-0001",
            student_name="Student 0001",
            student_code="1201",
            selected_answers={1: ["A"], 2: ["C"], 3: ["B"], 4: ["D"]},
            question_states={1: "filled", 2: "filled", 3: "filled", 4: "filled"},
        )
        clean_image = render_sheet(
            template=template,
            sheet=sheet,
            scale=4.0,
            rng=random.Random(7),
            include_marks=True,
        )
        config = build_augmentation_config(
            profile="extreme",
            shadow_probability=1.0,
            glare_probability=1.0,
            smudge_probability=1.0,
            mark_artifact_probability=1.0,
            optical_distortion_probability=1.0,
            jpeg_quality_min=42,
            jpeg_quality_max=42,
        )

        augmented, metadata = apply_augmentation(
            clean_image,
            rng=rng,
            template=template,
            sheet=sheet,
            scale=4.0,
            config=config,
        )

        self.assertEqual(augmented.shape, clean_image.shape)
        self.assertFalse(np.array_equal(augmented, clean_image))
        self.assertEqual(metadata["profile"], "extreme")
        self.assertTrue(metadata["shadow"]["enabled"])
        self.assertTrue(metadata["glare"]["enabled"])
        self.assertTrue(metadata["smudges"]["enabled"])
        self.assertTrue(metadata["markArtifacts"]["enabled"])
        self.assertTrue(metadata["opticalDistortion"]["enabled"])
        self.assertIn("jpeg", metadata["appliedEffects"])

    def test_generate_dataset_records_augmentation_config_and_trace(self) -> None:
        with tempfile.TemporaryDirectory(prefix="omr-synth-") as temp_dir:
            output_dir = Path(temp_dir) / "dataset"
            config = build_augmentation_config(
                profile="extreme",
                shadow_probability=1.0,
                glare_probability=1.0,
                smudge_probability=1.0,
                mark_artifact_probability=1.0,
                optical_distortion_probability=1.0,
                jpeg_quality_min=40,
                jpeg_quality_max=40,
            )

            manifest = generate_dataset(
                output_dir=output_dir,
                sample_count=1,
                seed=21,
                total_questions=6,
                options_count=4,
                template_type="STANDARD_V1",
                augmented_variants=1,
                blank_probability=0.0,
                multiple_probability=0.0,
                augmentation_config=config,
            )

            manifest_path = output_dir / "manifest.json"
            stored_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(manifest["augmentationConfig"]["profile"], "extreme")
            self.assertEqual(stored_manifest["augmentationConfig"]["jpegQualityMin"], 40)
            self.assertEqual(stored_manifest["barcodeFormat"], "code39")

            augmented_images = stored_manifest["samples"][0]["augmentedImages"]
            self.assertEqual(len(augmented_images), 1)
            augmentation = augmented_images[0]["augmentation"]
            self.assertEqual(augmentation["profile"], "extreme")
            self.assertTrue(augmentation["shadow"]["enabled"])
            self.assertTrue(augmentation["glare"]["enabled"])
            self.assertTrue(augmentation["smudges"]["enabled"])
            self.assertTrue(augmentation["markArtifacts"]["enabled"])
            self.assertTrue(augmentation["opticalDistortion"]["enabled"])

    def test_generate_dataset_supports_qr_barcode_format(self) -> None:
        with tempfile.TemporaryDirectory(prefix="omr-synth-qr-") as temp_dir:
            output_dir = Path(temp_dir) / "dataset"
            manifest = generate_dataset(
                output_dir=output_dir,
                sample_count=1,
                seed=22,
                total_questions=6,
                options_count=4,
                template_type="SIMULACRO_ICFES_V2_VERTICAL",
                session_config=build_vertical_session_config(),
                barcode_format="qr",
                augmented_variants=0,
                blank_probability=0.0,
                multiple_probability=0.0,
            )

            stored_manifest = json.loads((output_dir / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["barcodeFormat"], "qr")
            self.assertEqual(stored_manifest["barcodeFormat"], "qr")


def build_vertical_session_config() -> ExamSessionConfigEntry:
    return ExamSessionConfigEntry.from_json(
        {
            "version": 1,
            "totalQuestions": 6,
            "maxOptionsCount": 4,
            "sessions": [
                {
                    "sessionNumber": 1,
                    "name": "Sesion 1",
                    "questionCount": 3,
                    "questionStart": 1,
                    "questionEnd": 3,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 3,
                    "sections": [
                        {
                            "sectionCode": "S1",
                            "subjectCode": "MAT",
                            "name": "Matematicas",
                            "questionCount": 3,
                            "questionStart": 1,
                            "questionEnd": 3,
                            "displayQuestionStart": 1,
                            "displayQuestionEnd": 3,
                            "optionLabels": ["A", "B", "C", "D"],
                            "optionsCount": 4,
                        }
                    ],
                },
                {
                    "sessionNumber": 2,
                    "name": "Sesion 2",
                    "questionCount": 3,
                    "questionStart": 4,
                    "questionEnd": 6,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 3,
                    "sections": [
                        {
                            "sectionCode": "S2",
                            "subjectCode": "ING",
                            "name": "Ingles",
                            "questionCount": 3,
                            "questionStart": 4,
                            "questionEnd": 6,
                            "displayQuestionStart": 1,
                            "displayQuestionEnd": 3,
                            "optionLabels": ["A", "B", "C", "D"],
                            "optionsCount": 4,
                        }
                    ],
                }
            ],
        }
    )


if __name__ == "__main__":
    unittest.main()

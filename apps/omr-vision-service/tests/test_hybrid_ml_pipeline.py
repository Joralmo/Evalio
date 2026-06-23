from __future__ import annotations

import json
from pathlib import Path
import sys
import tempfile
import unittest


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.ml.barcode_model import BarcodeWindowModel  # noqa: E402
from app.ml.bubble_model import BubbleFillModel  # noqa: E402
from app.ml.registry import register_model  # noqa: E402
from app.ml.training_data import (  # noqa: E402
    build_barcode_training_samples_from_manifest,
    build_bubble_training_samples_from_manifest,
    load_manifest,
)
from app.omr.analyzer import OmrAnalyzer  # noqa: E402
from app.omr.synthetic_dataset import generate_dataset  # noqa: E402
from app.schemas import AnswerKeyEntry, ExamSheetEntry, ExamSessionConfigEntry  # noqa: E402


class HybridMlPipelineTest(unittest.TestCase):
    def test_hybrid_pipeline_reads_clean_vertical_sheet_with_trained_models(self) -> None:
        session_config = build_small_simulacro_session_config()

        with tempfile.TemporaryDirectory(prefix="omr-hybrid-") as temp_dir:
            dataset_dir = Path(temp_dir) / "dataset"
            generate_dataset(
                output_dir=dataset_dir,
                sample_count=4,
                seed=17,
                total_questions=12,
                options_count=8,
                template_type="SIMULACRO_ICFES_V2_VERTICAL",
                session_config=session_config,
                augmented_variants=0,
                blank_probability=0.0,
                multiple_probability=0.0,
            )
            manifest_path = dataset_dir / "manifest.json"
            manifest = load_manifest(manifest_path)

            bubble_samples, bubble_summary = build_bubble_training_samples_from_manifest(
                manifest,
                images="clean",
            )
            barcode_samples, barcode_summary = build_barcode_training_samples_from_manifest(
                manifest,
                images="clean",
            )

            models_dir = Path(temp_dir) / "models"
            bubble_model_path = models_dir / "bubble-model.json"
            barcode_model_path = models_dir / "barcode-model.json"
            registry_path = models_dir / "model_registry.json"

            BubbleFillModel.train(
                samples=bubble_samples,
                training_summary=bubble_summary,
            ).save(bubble_model_path)
            BarcodeWindowModel.train(
                samples=barcode_samples,
                training_summary=barcode_summary,
            ).save(barcode_model_path)

            register_model(
                registry_path=registry_path,
                stage="bubble",
                model_path=bubble_model_path,
                version="bubble-fill-gaussian/v1",
                extra={"kind": "bubble_fill_classifier"},
            )
            register_model(
                registry_path=registry_path,
                stage="barcode",
                model_path=barcode_model_path,
                version="barcode-window-gaussian/v1",
                extra={"kind": "barcode_window_classifier"},
            )

            first_sample = manifest["samples"][0]
            image_path = dataset_dir / str(first_sample["cleanImage"])
            analyzer = OmrAnalyzer(
                detector_mode="hybrid_ml",
                model_registry_path=str(registry_path),
            )
            result = analyzer.analyze(
                image_bytes=image_path.read_bytes(),
                total_questions=12,
                options_count=8,
                template_type="SIMULACRO_ICFES_V2_VERTICAL",
                is_normalized_input=False,
                session_config=session_config,
                answer_key=build_answer_key_from_sample(first_sample),
                exam_sheets=build_exam_sheets(manifest["samples"]),
            )

            self.assertEqual(result["detectorMode"], "hybrid_ml")
            self.assertEqual(
                result["recognizedExamSheetId"],
                str(first_sample["sheetId"]),
            )
            self.assertEqual(result["detectedCount"], 12)
            self.assertEqual(result["correctCount"], 12)
            self.assertIn("bubble", result["modelVersions"])
            self.assertIn("barcode", result["modelVersions"])


def build_small_simulacro_session_config() -> ExamSessionConfigEntry:
    return ExamSessionConfigEntry.from_json(
        {
            "version": 1,
            "totalQuestions": 12,
            "maxOptionsCount": 8,
            "sessions": [
                {
                    "sessionNumber": 1,
                    "name": "Primera sesión",
                    "questionCount": 8,
                    "questionStart": 1,
                    "questionEnd": 8,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 8,
                    "sections": [
                        {
                            "sectionCode": "S1",
                            "subjectCode": "MAT",
                            "name": "Matemáticas",
                            "questionCount": 4,
                            "questionStart": 1,
                            "questionEnd": 4,
                            "displayQuestionStart": 1,
                            "displayQuestionEnd": 4,
                            "optionLabels": ["A", "B", "C", "D"],
                            "optionsCount": 4,
                        },
                        {
                            "sectionCode": "S2",
                            "subjectCode": "ING",
                            "name": "Inglés",
                            "questionCount": 4,
                            "questionStart": 5,
                            "questionEnd": 8,
                            "displayQuestionStart": 5,
                            "displayQuestionEnd": 8,
                            "optionLabels": ["A", "B", "C", "D", "E", "F", "G", "H"],
                            "optionsCount": 8,
                        },
                    ],
                },
                {
                    "sessionNumber": 2,
                    "name": "Segunda sesión",
                    "questionCount": 4,
                    "questionStart": 9,
                    "questionEnd": 12,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 4,
                    "sections": [
                        {
                            "sectionCode": "S3",
                            "subjectCode": "SOC",
                            "name": "Sociales",
                            "questionCount": 4,
                            "questionStart": 9,
                            "questionEnd": 12,
                            "displayQuestionStart": 1,
                            "displayQuestionEnd": 4,
                            "optionLabels": ["A", "B", "C"],
                            "optionsCount": 3,
                        }
                    ],
                },
            ],
        }
    )


def build_answer_key_from_sample(sample: dict[str, object]) -> list[AnswerKeyEntry]:
    raw_answers = sample.get("selectedAnswers", {})
    if not isinstance(raw_answers, dict):
        return []
    answer_key: list[AnswerKeyEntry] = []
    for key, value in raw_answers.items():
        if not isinstance(value, list) or not value:
            continue
        answer_key.append(
            AnswerKeyEntry(
                question_number=int(key),
                correct_option=str(value[0]),
                score_weight=1.0,
            )
        )
    answer_key.sort(key=lambda item: item.question_number)
    return answer_key


def build_exam_sheets(samples: list[object]) -> list[ExamSheetEntry]:
    exam_sheets: list[ExamSheetEntry] = []
    for sample in samples:
        if not isinstance(sample, dict):
            continue
        exam_sheets.append(
            ExamSheetEntry.from_json(
                {
                    "id": sample["sheetId"],
                    "uniquePrintCode": f"UP-{sample['studentCode']}",
                    "student": {
                        "id": f"student-{sample['studentCode']}",
                        "studentCode": sample["studentCode"],
                        "firstName": str(sample["studentName"]).split(" ")[0],
                        "lastName": " ".join(str(sample["studentName"]).split(" ")[1:]),
                    },
                }
            )
        )
    return exam_sheets


if __name__ == "__main__":
    unittest.main()

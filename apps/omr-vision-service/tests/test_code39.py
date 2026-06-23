from __future__ import annotations

import sys
from pathlib import Path
import unittest

import cv2
import numpy as np


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.code39 import build_observed_barcode_signals, match_exam_sheet_from_barcode
from app.omr.synthetic_dataset import DEFAULT_SCALE, SyntheticSheet, render_sheet
from app.omr.template import build_template
from app.schemas import ExamSessionConfigEntry, ExamSheetEntry, build_exam_sheet_barcode_value


class Code39MatcherTest(unittest.TestCase):
    def test_matches_sheet_using_central_band_when_barcode_roi_edges_are_polluted(self) -> None:
        session_config = ExamSessionConfigEntry.from_json(
            {
                "version": 1,
                "totalQuestions": 4,
                "maxOptionsCount": 4,
                "sessions": [
                    {
                        "sessionNumber": 1,
                        "name": "Primera sesión",
                        "questionCount": 2,
                        "questionStart": 1,
                        "questionEnd": 2,
                        "displayQuestionStart": 1,
                        "displayQuestionEnd": 2,
                        "sections": [
                            {
                                "sectionCode": "S1",
                                "subjectCode": "MATEMATICAS",
                                "name": "Matemáticas",
                                "questionCount": 2,
                                "questionStart": 1,
                                "questionEnd": 2,
                                "displayQuestionStart": 1,
                                "displayQuestionEnd": 2,
                                "optionLabels": ["A", "B", "C", "D"],
                                "optionsCount": 4,
                            }
                        ],
                    },
                    {
                        "sessionNumber": 2,
                        "name": "Segunda sesión",
                        "questionCount": 2,
                        "questionStart": 3,
                        "questionEnd": 4,
                        "displayQuestionStart": 1,
                        "displayQuestionEnd": 2,
                        "sections": [
                            {
                                "sectionCode": "S2",
                                "subjectCode": "LECTURA_CRITICA",
                                "name": "Lectura crítica",
                                "questionCount": 2,
                                "questionStart": 3,
                                "questionEnd": 4,
                                "displayQuestionStart": 1,
                                "displayQuestionEnd": 2,
                                "optionLabels": ["A", "B", "C", "D"],
                                "optionsCount": 4,
                            }
                        ],
                    },
                ],
            }
        )
        template = build_template(
            4,
            4,
            template_type="SIMULACRO_ICFES_V2_VERTICAL",
            session_config=session_config,
        )
        image = render_sheet(
            template=template,
            sheet=SyntheticSheet(
                sample_id="simulacro-v2-barcode",
                sheet_id="sheet-simulacro-v2-0006",
                barcode_value=build_exam_sheet_barcode_value(
                    "sheet-simulacro-v2-0006",
                    template_type="SIMULACRO_ICFES_V2_VERTICAL",
                ),
                student_name="Nicolas Vega",
                student_code="SIMV-06",
                selected_answers={},
                question_states={},
            ),
            scale=DEFAULT_SCALE,
            rng=__import__("random").Random(11),
            include_marks=False,
        )
        barcode = template.barcode_region
        x0 = max(0, int(round(barcode.x * DEFAULT_SCALE)) - 8)
        y0 = max(0, int(round(barcode.y * DEFAULT_SCALE)) - 6)
        x1 = min(
            image.shape[1],
            int(round((barcode.x + barcode.width) * DEFAULT_SCALE)) + 8,
        )
        y1 = min(
            image.shape[0],
            int(round((barcode.y + barcode.height) * DEFAULT_SCALE)) + 6,
        )
        gray = cv2.cvtColor(image[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY)

        # Simula bordes oscuros por sombra/recorte en la captura real del campo.
        gray[:16, :] = 0
        gray[-16:, :] = 0

        observed_signals = build_observed_barcode_signals(gray)
        match = match_exam_sheet_from_barcode(
            gray,
            [
                build_exam_sheet("sheet-simulacro-v2-0006", "SIMV-06", "Nicolas", "Vega"),
                build_exam_sheet("sheet-simulacro-v2-0007", "SIMV-07", "Laura", "Gomez"),
                build_exam_sheet("sheet-simulacro-v2-0008", "SIMV-08", "Bruno", "Garcia"),
            ],
            template_type="SIMULACRO_ICFES_V2_VERTICAL",
        )

        self.assertGreaterEqual(len(observed_signals), 1)
        self.assertIsNotNone(match.sheet)
        self.assertEqual(match.sheet.id, "sheet-simulacro-v2-0006")
        self.assertGreaterEqual(match.confidence, 0.68)

    def test_matches_sheet_when_center_band_is_occluded_but_top_and_bottom_survive(self) -> None:
        template, image = render_vertical_sheet("sheet-simulacro-v2-0009")
        gray = extract_barcode_roi(template, image)
        height = gray.shape[0]
        occlusion_y0 = int(round(height * 0.34))
        occlusion_y1 = int(round(height * 0.66))
        gray[occlusion_y0:occlusion_y1, :] = 255

        match = match_exam_sheet_from_barcode(
            gray,
            [
                build_exam_sheet("sheet-simulacro-v2-0008", "SIMV-08", "Bruno", "Garcia"),
                build_exam_sheet("sheet-simulacro-v2-0009", "SIMV-09", "Ana", "Perez"),
                build_exam_sheet("sheet-simulacro-v2-0010", "SIMV-10", "Lina", "Diaz"),
            ],
            template_type="SIMULACRO_ICFES_V2_VERTICAL",
        )

        self.assertIsNotNone(match.sheet)
        self.assertEqual(match.sheet.id, "sheet-simulacro-v2-0009")
        self.assertGreaterEqual(match.confidence, 0.64)

    def test_matches_low_contrast_blurred_code39_with_localized_preprocessing(self) -> None:
        template, image = render_vertical_sheet("sheet-simulacro-v2-0011")
        gray = extract_barcode_roi(template, image)
        blurred = cv2.GaussianBlur(gray, (9, 9), 1.8)
        low_contrast = cv2.normalize(blurred, None, 72, 212, cv2.NORM_MINMAX)
        shadow = low_contrast.astype("float32")
        gradient = np.linspace(0.72, 1.0, shadow.shape[1], dtype="float32")
        shadow *= gradient[None, :]
        degraded = np.clip(shadow, 0, 255).astype("uint8")

        match = match_exam_sheet_from_barcode(
            degraded,
            [
                build_exam_sheet("sheet-simulacro-v2-0011", "SIMV-11", "Mara", "Ruiz"),
                build_exam_sheet("sheet-simulacro-v2-0012", "SIMV-12", "Luis", "Rojas"),
                build_exam_sheet("sheet-simulacro-v2-0013", "SIMV-13", "Diana", "Lopez"),
            ],
            template_type="SIMULACRO_ICFES_V2_VERTICAL",
        )

        self.assertIsNotNone(match.sheet)
        self.assertEqual(match.sheet.id, "sheet-simulacro-v2-0011")
        self.assertGreaterEqual(match.confidence, 0.64)

    def test_matches_qr_barcode_for_vertical_template(self) -> None:
        template, image = render_vertical_sheet(
            "sheet-simulacro-v2-0014",
            barcode_format="qr",
        )
        gray = extract_barcode_roi(template, image)

        match = match_exam_sheet_from_barcode(
            gray,
            [
                build_exam_sheet("sheet-simulacro-v2-0014", "SIMV-14", "Sara", "Rincon"),
                build_exam_sheet("sheet-simulacro-v2-0015", "SIMV-15", "Joel", "Leon"),
            ],
            template_type="SIMULACRO_ICFES_V2_VERTICAL",
        )

        self.assertIsNotNone(match.sheet)
        self.assertEqual(match.sheet.id, "sheet-simulacro-v2-0014")
        self.assertEqual(
            match.observed_code,
            build_exam_sheet_barcode_value(
                "sheet-simulacro-v2-0014",
                template_type="SIMULACRO_ICFES_V2_VERTICAL",
            ),
        )
        self.assertGreaterEqual(match.confidence, 0.95)


def build_exam_sheet(
    sheet_id: str,
    student_code: str,
    first_name: str,
    last_name: str,
) -> ExamSheetEntry:
    return ExamSheetEntry.from_json(
        {
            "id": sheet_id,
            "uniquePrintCode": f"UP-{student_code}",
            "student": {
                "id": f"student-{student_code.lower()}",
                "studentCode": student_code,
                "firstName": first_name,
                "lastName": last_name,
            },
        }
    )


def render_vertical_sheet(
    sheet_id: str,
    *,
    barcode_format: str = "code39",
) -> tuple[object, object]:
    session_config = ExamSessionConfigEntry.from_json(
        {
            "version": 1,
            "totalQuestions": 4,
            "maxOptionsCount": 4,
            "sessions": [
                {
                    "sessionNumber": 1,
                    "name": "Primera sesión",
                    "questionCount": 2,
                    "questionStart": 1,
                    "questionEnd": 2,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 2,
                    "sections": [
                        {
                            "sectionCode": "S1",
                            "subjectCode": "MATEMATICAS",
                            "name": "Matemáticas",
                            "questionCount": 2,
                            "questionStart": 1,
                            "questionEnd": 2,
                            "displayQuestionStart": 1,
                            "displayQuestionEnd": 2,
                            "optionLabels": ["A", "B", "C", "D"],
                            "optionsCount": 4,
                        }
                    ],
                },
                {
                    "sessionNumber": 2,
                    "name": "Segunda sesión",
                    "questionCount": 2,
                    "questionStart": 3,
                    "questionEnd": 4,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 2,
                    "sections": [
                        {
                            "sectionCode": "S2",
                            "subjectCode": "LECTURA_CRITICA",
                            "name": "Lectura crítica",
                            "questionCount": 2,
                            "questionStart": 3,
                            "questionEnd": 4,
                            "displayQuestionStart": 1,
                            "displayQuestionEnd": 2,
                            "optionLabels": ["A", "B", "C", "D"],
                            "optionsCount": 4,
                        }
                    ],
                },
            ],
        }
    )
    template = build_template(
        4,
        4,
        template_type="SIMULACRO_ICFES_V2_VERTICAL",
        session_config=session_config,
    )
    image = render_sheet(
        template=template,
        sheet=SyntheticSheet(
            sample_id=sheet_id,
            sheet_id=sheet_id,
            barcode_value=build_exam_sheet_barcode_value(
                sheet_id,
                template_type="SIMULACRO_ICFES_V2_VERTICAL",
            ),
            student_name="Nicolas Vega",
            student_code="SIMV-06",
            selected_answers={},
            question_states={},
        ),
        scale=DEFAULT_SCALE,
        rng=__import__("random").Random(11),
        include_marks=False,
        barcode_format=barcode_format,
    )
    return template, image


def extract_barcode_roi(template, image):
    barcode = template.barcode_region
    x0 = max(0, int(round(barcode.x * DEFAULT_SCALE)) - 8)
    y0 = max(0, int(round(barcode.y * DEFAULT_SCALE)) - 6)
    x1 = min(
        image.shape[1],
        int(round((barcode.x + barcode.width) * DEFAULT_SCALE)) + 8,
    )
    y1 = min(
        image.shape[0],
        int(round((barcode.y + barcode.height) * DEFAULT_SCALE)) + 6,
    )
    return cv2.cvtColor(image[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY)


if __name__ == "__main__":
    unittest.main()

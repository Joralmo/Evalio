from __future__ import annotations

import sys
from pathlib import Path
import unittest

import cv2


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.analyzer import OmrAnalyzer
from app.omr.synthetic_dataset import DEFAULT_SCALE, SyntheticSheet, render_sheet
from app.omr.template import build_template
from app.schemas import (
    AnswerKeyEntry,
    ExamSessionConfigEntry,
    ExamSheetEntry,
    build_exam_sheet_barcode_value,
)


class OmrMultiTemplateAnalyzerTest(unittest.TestCase):
    def setUp(self) -> None:
        self.analyzer = OmrAnalyzer()

    def test_reads_clean_standard_sheet(self) -> None:
        for total_questions in (20, 30, 50):
            for options_count in (4, 5):
                with self.subTest(
                    total_questions=total_questions,
                    options_count=options_count,
                ):
                    option_labels = ["A", "B", "C", "D", "E"][:options_count]
                    sheet_id = f"sheet-standard-{total_questions}-{options_count}"
                    template = build_template(
                        total_questions,
                        options_count,
                        template_type="STANDARD_V1",
                    )
                    answer_key = [
                        AnswerKeyEntry(
                            question_number=question_number,
                            correct_option=option_labels[
                                (question_number - 1) % options_count
                            ],
                            score_weight=1.0,
                        )
                        for question_number in range(1, total_questions + 1)
                    ]
                    selected_answers = {
                        entry.question_number: [entry.correct_option]
                        for entry in answer_key
                    }
                    image_bytes = render_png_bytes(
                        template=template,
                        sheet=SyntheticSheet(
                            sample_id=sheet_id,
                            sheet_id=sheet_id,
                            barcode_value=build_exam_sheet_barcode_value(
                                sheet_id,
                                template_type="STANDARD_V1",
                            ),
                            student_name="Ana Lopez",
                            student_code=f"STD-{total_questions}-{options_count}",
                            selected_answers=selected_answers,
                            question_states={
                                question_number: "filled"
                                for question_number in range(1, total_questions + 1)
                            },
                        ),
                    )

                    result = self.analyzer.analyze(
                        image_bytes=image_bytes,
                        total_questions=total_questions,
                        options_count=options_count,
                        template_type="STANDARD_V1",
                        is_normalized_input=False,
                        session_config=None,
                        answer_key=answer_key,
                        exam_sheets=[
                            ExamSheetEntry.from_json(
                                {
                                    "id": sheet_id,
                                    "uniquePrintCode": f"UP-{sheet_id}",
                                    "student": {
                                        "id": f"student-{sheet_id}",
                                        "studentCode": f"STD-{total_questions}-{options_count}",
                                        "firstName": "Ana",
                                        "lastName": "Lopez",
                                    },
                                }
                            )
                        ],
                    )

                    self.assertEqual(result["recognizedExamSheetId"], sheet_id)
                    self.assertGreaterEqual(result["identityConfidence"], 0.72)
                    self.assertEqual(result["detectedCount"], total_questions)
                    self.assertEqual(result["correctCount"], total_questions)
                    self.assertEqual(result["incorrectCount"], 0)
                    self.assertFalse(result["requiresManualReview"])

    def test_reads_clean_simulacro_sheet_with_variable_options(self) -> None:
        session_config = build_simulacro_session_config()
        template = build_template(
            223,
            8,
            template_type="SIMULACRO_ICFES_V1",
            session_config=session_config,
        )
        answer_key = build_simulacro_answer_key(session_config)
        selected_answers = {
            entry.question_number: [entry.correct_option] for entry in answer_key
        }
        image_bytes = render_png_bytes(
            template=template,
            sheet=SyntheticSheet(
                sample_id="simulacro-clean",
                sheet_id="sheet-simulacro-0001",
                barcode_value=build_exam_sheet_barcode_value(
                    "sheet-simulacro-0001",
                    template_type="SIMULACRO_ICFES_V1",
                ),
                student_name="Bruno Garcia",
                student_code="SIM-01",
                selected_answers=selected_answers,
                question_states={
                    question_number: "filled"
                    for question_number in range(1, 224)
                },
            ),
        )

        result = self.analyzer.analyze(
            image_bytes=image_bytes,
            total_questions=223,
            options_count=8,
            template_type="SIMULACRO_ICFES_V1",
            is_normalized_input=False,
            session_config=session_config,
            answer_key=answer_key,
            exam_sheets=[
                ExamSheetEntry.from_json(
                    {
                        "id": "sheet-simulacro-0001",
                        "uniquePrintCode": "UP-SIM-01",
                        "student": {
                            "id": "student-2",
                            "studentCode": "SIM-01",
                            "firstName": "Bruno",
                            "lastName": "Garcia",
                        },
                    }
                )
            ],
        )

        answers_by_question = {
            int(answer["questionNumber"]): answer for answer in result["answers"]
        }

        self.assertEqual(result["recognizedExamSheetId"], "sheet-simulacro-0001")
        self.assertGreaterEqual(result["identityConfidence"], 0.72)
        self.assertEqual(result["detectedCount"], 223)
        self.assertEqual(result["correctCount"], 223)
        self.assertEqual(result["incorrectCount"], 0)
        self.assertFalse(result["requiresManualReview"])
        self.assertEqual(answers_by_question[76]["selectedOption"], "G")
        self.assertEqual(answers_by_question[77]["selectedOption"], "H")
        self.assertEqual(answers_by_question[82]["selectedOption"], "E")
        self.assertEqual(answers_by_question[84]["selectedOption"], "G")
        self.assertEqual(answers_by_question[223]["selectedOption"], "C")

    def test_reads_clean_vertical_simulacro_sheet_with_variable_options(self) -> None:
        session_config = build_simulacro_session_config()
        template = build_template(
            223,
            8,
            template_type="SIMULACRO_ICFES_V2_VERTICAL",
            session_config=session_config,
        )
        answer_key = build_simulacro_answer_key(session_config)
        selected_answers = {
            entry.question_number: [entry.correct_option] for entry in answer_key
        }
        image_bytes = render_png_bytes(
            template=template,
            sheet=SyntheticSheet(
                sample_id="simulacro-vertical-clean",
                sheet_id="sheet-simulacro-vertical-0001",
                barcode_value=build_exam_sheet_barcode_value(
                    "sheet-simulacro-vertical-0001",
                    template_type="SIMULACRO_ICFES_V2_VERTICAL",
                ),
                student_name="Laura Gomez",
                student_code="SIMV-01",
                selected_answers=selected_answers,
                question_states={
                    question_number: "filled"
                    for question_number in range(1, 224)
                },
            ),
        )

        result = self.analyzer.analyze(
            image_bytes=image_bytes,
            total_questions=223,
            options_count=8,
            template_type="SIMULACRO_ICFES_V2_VERTICAL",
            is_normalized_input=False,
            session_config=session_config,
            answer_key=answer_key,
            exam_sheets=[
                ExamSheetEntry.from_json(
                    {
                        "id": "sheet-simulacro-vertical-0001",
                        "uniquePrintCode": "UP-SIMV-01",
                        "student": {
                            "id": "student-3",
                            "studentCode": "SIMV-01",
                            "firstName": "Laura",
                            "lastName": "Gomez",
                        },
                    }
                )
            ],
        )

        answers_by_question = {
            int(answer["questionNumber"]): answer for answer in result["answers"]
        }

        self.assertEqual(
            result["recognizedExamSheetId"], "sheet-simulacro-vertical-0001"
        )
        self.assertGreaterEqual(result["identityConfidence"], 0.64)
        self.assertEqual(result["detectedCount"], 223)
        self.assertEqual(result["correctCount"], 223)
        self.assertEqual(result["incorrectCount"], 0)
        self.assertFalse(result["requiresManualReview"])
        self.assertEqual(answers_by_question[76]["selectedOption"], "G")
        self.assertEqual(answers_by_question[77]["selectedOption"], "H")
        self.assertEqual(answers_by_question[82]["selectedOption"], "E")
        self.assertEqual(answers_by_question[84]["selectedOption"], "G")
        self.assertEqual(answers_by_question[223]["selectedOption"], "C")


def render_png_bytes(*, template, sheet: SyntheticSheet) -> bytes:
    image = render_sheet(
        template=template,
        sheet=sheet,
        scale=DEFAULT_SCALE,
        rng=__import__("random").Random(7),
        include_marks=True,
    )
    ok, buffer = cv2.imencode(".png", image)
    if not ok:
        raise AssertionError("No fue posible codificar la imagen de prueba.")
    return buffer.tobytes()


def build_simulacro_session_config() -> ExamSessionConfigEntry:
    return ExamSessionConfigEntry.from_json(
        {
            "version": 1,
            "totalQuestions": 223,
            "maxOptionsCount": 8,
            "sessions": [
                {
                    "sessionNumber": 1,
                    "name": "Primera sesión",
                    "questionCount": 130,
                    "questionStart": 1,
                    "questionEnd": 130,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 130,
                    "sections": [
                        section_json(
                            session_number=1,
                            section_index=1,
                            subject_code="SOCIALES_CIUDADANAS",
                            name="Sociales y ciudadanas",
                            question_count=25,
                            options_count=4,
                            display_question_start=1,
                            question_start=1,
                        ),
                        section_json(
                            session_number=1,
                            section_index=2,
                            subject_code="MATEMATICAS",
                            name="Matemáticas",
                            question_count=25,
                            options_count=4,
                            display_question_start=26,
                            question_start=26,
                        ),
                        section_json(
                            session_number=1,
                            section_index=3,
                            subject_code="CIENCIAS_NATURALES",
                            name="Ciencias naturales",
                            question_count=25,
                            options_count=4,
                            display_question_start=51,
                            question_start=51,
                        ),
                        section_json(
                            session_number=1,
                            section_index=4,
                            subject_code="INGLES",
                            name="Inglés",
                            question_count=55,
                            options_count=8,
                            display_question_start=76,
                            question_start=76,
                        ),
                    ],
                },
                {
                    "sessionNumber": 2,
                    "name": "Segunda sesión",
                    "questionCount": 93,
                    "questionStart": 131,
                    "questionEnd": 223,
                    "displayQuestionStart": 1,
                    "displayQuestionEnd": 93,
                    "sections": [
                        section_json(
                            session_number=2,
                            section_index=1,
                            subject_code="MATEMATICAS",
                            name="Matemáticas",
                            question_count=20,
                            options_count=4,
                            display_question_start=1,
                            question_start=131,
                        ),
                        section_json(
                            session_number=2,
                            section_index=2,
                            subject_code="LECTURA_CRITICA",
                            name="Lectura crítica",
                            question_count=35,
                            options_count=4,
                            display_question_start=21,
                            question_start=151,
                        ),
                        section_json(
                            session_number=2,
                            section_index=3,
                            subject_code="SOCIALES_CIUDADANAS",
                            name="Sociales y ciudadanas",
                            question_count=19,
                            options_count=4,
                            display_question_start=56,
                            question_start=186,
                        ),
                        section_json(
                            session_number=2,
                            section_index=4,
                            subject_code="CIENCIAS_NATURALES",
                            name="Ciencias naturales",
                            question_count=19,
                            options_count=4,
                            display_question_start=75,
                            question_start=205,
                        ),
                    ],
                },
            ],
        }
    )


def build_simulacro_answer_key(
    session_config: ExamSessionConfigEntry,
) -> list[AnswerKeyEntry]:
    answer_key: list[AnswerKeyEntry] = []

    for session in session_config.sessions:
        for section in session.sections:
            labels = list(section.option_labels)
            for question_number in range(section.question_start, section.question_end + 1):
                if section.subject_code == "INGLES":
                    option = labels[(question_number - section.question_start + 6) % len(labels)]
                else:
                    option = labels[(question_number - section.question_start) % len(labels)]
                answer_key.append(
                    AnswerKeyEntry(
                        question_number=question_number,
                        correct_option=option,
                        score_weight=1.0,
                    )
                )

    return answer_key


def section_json(
    *,
    session_number: int,
    section_index: int,
    subject_code: str,
    name: str,
    question_count: int,
    options_count: int,
    display_question_start: int,
    question_start: int,
) -> dict[str, object]:
    option_labels = ["A", "B", "C", "D", "E", "F", "G", "H"][:options_count]
    return {
        "sectionCode": f"S{session_number}_SEC_{section_index:02d}",
        "subjectCode": subject_code,
        "name": name,
        "questionCount": question_count,
        "questionStart": question_start,
        "questionEnd": question_start + question_count - 1,
        "displayQuestionStart": display_question_start,
        "displayQuestionEnd": display_question_start + question_count - 1,
        "optionLabels": option_labels,
        "optionsCount": options_count,
    }


if __name__ == "__main__":
    unittest.main()

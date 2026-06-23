from __future__ import annotations

from dataclasses import dataclass
import hashlib
from typing import Any, Optional


def build_exam_sheet_barcode_value(
    raw_id: str,
    *,
    template_type: str = "STANDARD_V1",
) -> str:
    normalized = str(raw_id or "").strip().upper()
    normalized_template_type = str(template_type or "STANDARD_V1").strip().upper()

    if normalized_template_type == "SIMULACRO_ICFES_V2_VERTICAL":
        return normalized

    hash_length = 8
    suffix = hashlib.sha1(normalized.encode("utf-8")).hexdigest().upper()[:hash_length]
    return f"S{suffix}"


@dataclass(frozen=True)
class AnswerKeyEntry:
    question_number: int
    correct_option: str
    score_weight: float

    @classmethod
    def from_json(cls, raw: dict[str, Any]) -> "AnswerKeyEntry":
        return cls(
            question_number=int(raw.get("questionNumber", 0) or 0),
            correct_option=str(raw.get("correctOption", "") or "").upper(),
            score_weight=float(raw.get("scoreWeight", 0) or 0),
        )


@dataclass(frozen=True)
class ExamSheetStudent:
    id: str
    student_code: str
    first_name: str
    last_name: Optional[str]

    @classmethod
    def from_json(cls, raw: dict[str, Any]) -> "ExamSheetStudent":
        return cls(
            id=str(raw.get("id", "") or ""),
            student_code=str(raw.get("studentCode", "") or ""),
            first_name=str(raw.get("firstName", "") or ""),
            last_name=(str(raw["lastName"]) if raw.get("lastName") else None),
        )

    @property
    def full_name(self) -> str:
        parts = [self.first_name.strip(), (self.last_name or "").strip()]
        return " ".join(part for part in parts if part)


@dataclass(frozen=True)
class ExamSheetEntry:
    id: str
    unique_print_code: str
    student: ExamSheetStudent

    @classmethod
    def from_json(cls, raw: dict[str, Any]) -> "ExamSheetEntry":
        return cls(
            id=str(raw.get("id", "") or ""),
            unique_print_code=str(raw.get("uniquePrintCode", "") or ""),
            student=ExamSheetStudent.from_json(
                raw.get("student", {}) if isinstance(raw.get("student"), dict) else {}
            ),
        )

    def barcode_value(self, *, template_type: str = "STANDARD_V1") -> str:
        return build_exam_sheet_barcode_value(self.id, template_type=template_type)


@dataclass(frozen=True)
class ExamSectionConfigEntry:
    section_code: str
    subject_code: str
    name: str
    question_count: int
    question_start: int
    question_end: int
    display_question_start: int
    display_question_end: int
    option_labels: tuple[str, ...]
    options_count: int

    @classmethod
    def from_json(cls, raw: dict[str, Any]) -> "ExamSectionConfigEntry":
        option_labels = tuple(
            str(value or "").upper()
            for value in raw.get("optionLabels", [])
            if str(value or "").strip()
        )

        return cls(
            section_code=str(raw.get("sectionCode", "") or ""),
            subject_code=str(raw.get("subjectCode", "") or ""),
            name=str(raw.get("name", "") or ""),
            question_count=int(raw.get("questionCount", 0) or 0),
            question_start=int(raw.get("questionStart", 0) or 0),
            question_end=int(raw.get("questionEnd", 0) or 0),
            display_question_start=int(raw.get("displayQuestionStart", 0) or 0),
            display_question_end=int(raw.get("displayQuestionEnd", 0) or 0),
            option_labels=option_labels,
            options_count=int(raw.get("optionsCount", len(option_labels)) or 0),
        )


@dataclass(frozen=True)
class ExamSessionConfigSessionEntry:
    session_number: int
    name: str
    question_count: int
    question_start: int
    question_end: int
    display_question_start: int
    display_question_end: int
    sections: tuple[ExamSectionConfigEntry, ...]

    @classmethod
    def from_json(cls, raw: dict[str, Any]) -> "ExamSessionConfigSessionEntry":
        return cls(
            session_number=int(raw.get("sessionNumber", 0) or 0),
            name=str(raw.get("name", "") or ""),
            question_count=int(raw.get("questionCount", 0) or 0),
            question_start=int(raw.get("questionStart", 0) or 0),
            question_end=int(raw.get("questionEnd", 0) or 0),
            display_question_start=int(raw.get("displayQuestionStart", 0) or 0),
            display_question_end=int(raw.get("displayQuestionEnd", 0) or 0),
            sections=tuple(
                ExamSectionConfigEntry.from_json(item)
                for item in raw.get("sections", [])
                if isinstance(item, dict)
            ),
        )


@dataclass(frozen=True)
class ExamSessionConfigEntry:
    version: int
    total_questions: int
    max_options_count: int
    sessions: tuple[ExamSessionConfigSessionEntry, ...]

    @classmethod
    def from_json(cls, raw: dict[str, Any]) -> "ExamSessionConfigEntry":
        return cls(
            version=int(raw.get("version", 1) or 1),
            total_questions=int(raw.get("totalQuestions", 0) or 0),
            max_options_count=int(raw.get("maxOptionsCount", 0) or 0),
            sessions=tuple(
                ExamSessionConfigSessionEntry.from_json(item)
                for item in raw.get("sessions", [])
                if isinstance(item, dict)
            ),
        )

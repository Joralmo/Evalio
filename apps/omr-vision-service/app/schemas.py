from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional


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

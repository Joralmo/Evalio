from __future__ import annotations

import json
from typing import Any, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from .auth import require_authenticated_user
from .omr.analyzer import OmrAnalyzer
from .schemas import AnswerKeyEntry, ExamSheetEntry
from .settings import load_settings

app = FastAPI(title="Evalio OMR Vision Service", version="1.0.0")
analyzer = OmrAnalyzer()
settings = load_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/omr/analyze")
async def analyze_omr(
    image: UploadFile = File(...),
    examId: str = Form(...),
    totalQuestions: int = Form(...),
    optionsCount: int = Form(...),
    answerKey: Optional[str] = Form(default=None),
    examSheets: Optional[str] = Form(default=None),
    _user: dict[str, Any] = Depends(require_authenticated_user),
) -> dict[str, Any]:
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes enviar una imagen válida para analizar la hoja.",
        )

    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La imagen enviada está vacía.",
        )

    try:
        parsed_answer_key = parse_answer_key(answerKey)
        parsed_exam_sheets = parse_exam_sheets(examSheets)
        result = analyzer.analyze(
            image_bytes=image_bytes,
            total_questions=totalQuestions,
            options_count=optionsCount,
            answer_key=parsed_answer_key,
            exam_sheets=parsed_exam_sheets,
        )
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from error
    except Exception as error:  # pragma: no cover
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"No fue posible completar la lectura OMR: {error}",
        ) from error

    return {
        "message": "Lectura OMR completada.",
        "data": {
            **result,
            "examId": examId,
        },
    }


def parse_answer_key(raw: Optional[str]) -> list[AnswerKeyEntry]:
    if raw is None or not raw.strip():
        return []
    parsed = json.loads(raw)
    if not isinstance(parsed, list):
        raise ValueError("La clave de respuestas enviada no tiene un formato válido.")
    return [AnswerKeyEntry.from_json(item) for item in parsed if isinstance(item, dict)]


def parse_exam_sheets(raw: Optional[str]) -> list[ExamSheetEntry]:
    if raw is None or not raw.strip():
        return []
    parsed = json.loads(raw)
    if not isinstance(parsed, list):
        raise ValueError("La lista de hojas enviada no tiene un formato válido.")
    return [ExamSheetEntry.from_json(item) for item in parsed if isinstance(item, dict)]

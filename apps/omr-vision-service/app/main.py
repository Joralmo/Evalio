from __future__ import annotations

import json
import logging
from typing import Any, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from .auth import require_authenticated_user
from .omr.analyzer import OmrAnalyzer
from .schemas import AnswerKeyEntry, ExamSessionConfigEntry, ExamSheetEntry
from .settings import load_settings

logger = logging.getLogger("omr-vision-service")
logger.setLevel(logging.INFO)
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(levelname)s: %(message)s"))
    logger.addHandler(handler)
logger.propagate = False

app = FastAPI(title="Evalio OMR Vision Service", version="1.0.0")
settings = load_settings()
analyzer = OmrAnalyzer(
    detector_mode=settings.omr_detector_mode,
    model_registry_path=settings.omr_model_registry_path,
    debug_dump_enabled=settings.omr_debug_dump_enabled,
    debug_dump_dir=settings.omr_debug_dump_dir,
)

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
    templateType: str = Form(default="STANDARD_V1"),
    isNormalized: str = Form(default="false"),
    sessionConfig: Optional[str] = Form(default=None),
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
        parsed_session_config = parse_session_config(sessionConfig)
        result = analyzer.analyze(
            image_bytes=image_bytes,
            exam_id=examId,
            total_questions=totalQuestions,
            options_count=optionsCount,
            template_type=templateType,
            is_normalized_input=parse_boolean_form_value(isNormalized),
            session_config=parsed_session_config,
            answer_key=parsed_answer_key,
            exam_sheets=parsed_exam_sheets,
        )
    except ValueError as error:
        logger.warning(
            "OMR 422 | examId=%s | totalQuestions=%s | optionsCount=%s | templateType=%s | detail=%s",
            examId,
            totalQuestions,
            optionsCount,
            templateType,
            error,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from error
    except Exception as error:  # pragma: no cover
        logger.exception(
            "OMR 500 | examId=%s | totalQuestions=%s | optionsCount=%s | templateType=%s",
            examId,
            totalQuestions,
            optionsCount,
            templateType,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"No fue posible completar la lectura OMR: {error}",
        ) from error

    logger.info(
        (
            "OMR 200 | examId=%s | templateType=%s | isNormalized=%s | "
            "detectorMode=%s | failureStage=%s | detected=%s | blank=%s | "
            "ambiguous=%s | multiple=%s | identity=%.4f | debugDumpDir=%s | "
            "stageConfidences=%s | debug=%s"
        ),
        examId,
        templateType,
        parse_boolean_form_value(isNormalized),
        result.get("detectorMode"),
        result.get("failureStage"),
        result.get("detectedCount"),
        result.get("blankCount"),
        result.get("ambiguousCount"),
        result.get("multipleCount"),
        float(result.get("identityConfidence", 0.0) or 0.0),
        (result.get("debug") or {}).get("debugDumpDir"),
        result.get("stageConfidences"),
        result.get("debug"),
    )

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


def parse_session_config(raw: Optional[str]) -> Optional[ExamSessionConfigEntry]:
    if raw is None or not raw.strip():
        return None
    parsed = json.loads(raw)
    if not isinstance(parsed, dict):
        raise ValueError("La configuración de sesiones enviada no tiene un formato válido.")
    return ExamSessionConfigEntry.from_json(parsed)


def parse_boolean_form_value(raw: Optional[str]) -> bool:
    value = str(raw or "").strip().lower()
    return value in {"1", "true", "yes", "si", "sí"}

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any, Callable, Optional


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.analyzer import OmrAnalyzer  # noqa: E402
from app.schemas import ExamSessionConfigEntry, ExamSheetEntry  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Evalua un dataset sintetico OMR y resume precision de barcode y respuestas."
        ),
    )
    parser.add_argument(
        "--manifest",
        required=True,
        help="Ruta al manifest.json generado por generate_synthetic_omr.py.",
    )
    parser.add_argument(
        "--images",
        choices=("clean", "augmented", "all"),
        default="all",
        help="Que imagenes evaluar del manifest.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Maximo de imagenes a evaluar. 0 = todas.",
    )
    parser.add_argument(
        "--output-report",
        default=None,
        help="Ruta opcional para guardar el reporte JSON. Por defecto se escribe junto al manifest.",
    )
    parser.add_argument(
        "--detector-mode",
        choices=("auto", "classic", "hybrid_ml"),
        default="auto",
        help="Modo interno del analizador a usar en la evaluación.",
    )
    parser.add_argument(
        "--registry",
        default=None,
        help="Ruta opcional al model_registry.json para el modo hybrid_ml/auto.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    manifest_path = Path(args.manifest).resolve()
    dataset_root = manifest_path.parent
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(manifest, dict):
        raise ValueError("El manifest debe contener un objeto JSON.")

    template_type = str(manifest.get("templateType", "STANDARD_V1") or "STANDARD_V1")
    total_questions = int(manifest.get("totalQuestions", 0) or 0)
    options_count = int(manifest.get("optionsCount", 0) or 0)
    session_config = parse_session_config(manifest.get("sessionConfig"))
    samples = manifest.get("samples")
    if not isinstance(samples, list) or not samples:
        raise ValueError("El manifest no contiene muestras para evaluar.")

    exam_sheets = build_exam_sheets(samples)
    image_records = collect_image_records(dataset_root, samples, args.images)
    if args.limit > 0:
        image_records = image_records[: args.limit]

    analyzer = OmrAnalyzer(
        detector_mode=args.detector_mode,
        model_registry_path=args.registry,
    )
    report = evaluate_records(
        analyzer=analyzer,
        image_records=image_records,
        exam_sheets=exam_sheets,
        template_type=template_type,
        total_questions=total_questions,
        options_count=options_count,
        session_config=session_config,
        progress_callback=print_record_progress(f"eval:{args.detector_mode}"),
    )
    report.update(
        {
            "manifest": str(manifest_path),
            "datasetRoot": str(dataset_root),
            "templateType": template_type,
            "totalQuestions": total_questions,
            "optionsCount": options_count,
            "evaluatedImages": len(image_records),
            "detectorMode": args.detector_mode,
            "registryPath": str(Path(args.registry).resolve()) if args.registry else None,
        }
    )

    output_path = (
        Path(args.output_report).resolve()
        if args.output_report
        else dataset_root / "evaluation_report.json"
    )
    output_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print("Evaluacion sintetica completada.")
    print(f"Plantilla: {template_type}")
    print(f"Imagenes evaluadas: {report['evaluatedImages']}")
    print(
        f"Reconocimiento de hoja: {report['identity']['recognizedRate']:.2%} "
        f"(barcode correcto en {report['identity']['recognizedCount']}/{report['evaluatedImages']})"
    )
    print(
        f"Precision exacta por pregunta: {report['answers']['exactQuestionAccuracy']:.2%}"
    )
    print(
        f"Precision en preguntas llenas: {report['answers']['filledQuestionAccuracy']:.2%}"
    )
    print(
        f"Recall de blancos: {report['answers']['blankRecall']:.2%} | "
        f"recall de multiples/revisar: {report['answers']['reviewRecall']:.2%}"
    )
    print(
        f"Promedio detectadas: {report['counts']['averageDetected']:.2f} | "
        f"blancos: {report['counts']['averageBlank']:.2f} | "
        f"por revisar: {report['counts']['averageReview']:.2f}"
    )
    print(f"Reporte: {output_path}")


def parse_session_config(
    raw: Any,
) -> Optional[ExamSessionConfigEntry]:
    if not isinstance(raw, dict):
        return None
    return ExamSessionConfigEntry.from_json(raw)


def build_exam_sheets(samples: list[Any]) -> list[ExamSheetEntry]:
    exam_sheets: list[ExamSheetEntry] = []
    for sample in samples:
        if not isinstance(sample, dict):
            continue
        exam_sheets.append(
            ExamSheetEntry.from_json(
                {
                    "id": str(sample.get("sheetId", "") or ""),
                    "uniquePrintCode": f"UP-{sample.get('studentCode', '')}",
                    "student": {
                        "id": f"student-{sample.get('studentCode', '')}",
                        "studentCode": str(sample.get("studentCode", "") or ""),
                        "firstName": str(sample.get("studentName", "") or "").split(" ")[0],
                        "lastName": " ".join(
                            str(sample.get("studentName", "") or "").split(" ")[1:]
                        ),
                    },
                }
            )
        )
    return exam_sheets


def collect_image_records(
    dataset_root: Path,
    samples: list[Any],
    image_mode: str,
) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for sample in samples:
        if not isinstance(sample, dict):
            continue
        base_record = {
            "sampleId": str(sample.get("sampleId", "") or ""),
            "sheetId": str(sample.get("sheetId", "") or ""),
            "selectedAnswers": normalize_selected_answers(sample.get("selectedAnswers")),
            "questionStates": normalize_question_states(sample.get("questionStates")),
            "studentCode": str(sample.get("studentCode", "") or ""),
        }
        if image_mode in {"clean", "all"} and sample.get("cleanImage"):
            records.append(
                {
                    **base_record,
                    "kind": "clean",
                    "path": (dataset_root / str(sample["cleanImage"])).resolve(),
                }
            )

        if image_mode in {"augmented", "all"} and isinstance(
            sample.get("augmentedImages"), list
        ):
            for item in sample["augmentedImages"]:
                if not isinstance(item, dict) or not item.get("path"):
                    continue
                records.append(
                    {
                        **base_record,
                        "kind": "augmented",
                        "path": (dataset_root / str(item["path"])).resolve(),
                    }
                )
    return records


def normalize_selected_answers(raw: Any) -> dict[int, list[str]]:
    if not isinstance(raw, dict):
        return {}
    normalized: dict[int, list[str]] = {}
    for key, value in raw.items():
        if not isinstance(value, list):
            continue
        try:
            question_number = int(key)
        except (TypeError, ValueError):
            continue
        normalized[question_number] = [
            str(option or "").upper()
            for option in value
            if str(option or "").strip()
        ]
    return normalized


def normalize_question_states(raw: Any) -> dict[int, str]:
    if not isinstance(raw, dict):
        return {}
    normalized: dict[int, str] = {}
    for key, value in raw.items():
        try:
            question_number = int(key)
        except (TypeError, ValueError):
            continue
        normalized[question_number] = str(value or "").strip().lower()
    return normalized


def evaluate_records(
    *,
    analyzer: OmrAnalyzer,
    image_records: list[dict[str, Any]],
    exam_sheets: list[ExamSheetEntry],
    template_type: str,
    total_questions: int,
    options_count: int,
    session_config: Optional[ExamSessionConfigEntry],
    progress_callback: Optional[Callable[[int, int, dict[str, Any]], None]] = None,
) -> dict[str, Any]:
    recognized_count = 0
    exact_question_matches = 0
    total_question_count = 0
    total_filled_questions = 0
    matched_filled_questions = 0
    total_blank_questions = 0
    matched_blank_questions = 0
    total_review_questions = 0
    matched_review_questions = 0
    total_detected = 0
    total_blank = 0
    total_review = 0
    out_of_bounds_marks = 0
    option_totals: dict[str, int] = {}
    option_hits: dict[str, int] = {}
    failures: list[dict[str, Any]] = []

    total_records = len(image_records)
    for index, record in enumerate(image_records, start=1):
        if progress_callback is not None:
            progress_callback(index, total_records, record)
        image_bytes = record["path"].read_bytes()
        result = analyzer.analyze(
            image_bytes=image_bytes,
            total_questions=total_questions,
            options_count=options_count,
            template_type=template_type,
            is_normalized_input=False,
            session_config=session_config,
            answer_key=[],
            exam_sheets=exam_sheets,
        )

        if result.get("recognizedExamSheetId") == record["sheetId"]:
            recognized_count += 1

        total_detected += int(result.get("detectedCount", 0) or 0)
        total_blank += int(result.get("blankCount", 0) or 0)
        total_review += int(result.get("ambiguousCount", 0) or 0) + int(
            result.get("multipleCount", 0) or 0
        )

        for mark in result.get("overlayMarks", []):
            if not isinstance(mark, dict):
                continue
            x = float(mark.get("x", 0.0) or 0.0)
            y = float(mark.get("y", 0.0) or 0.0)
            if x < 0.0 or x > 1.0 or y < 0.0 or y > 1.0:
                out_of_bounds_marks += 1

        answers_by_question = {
            int(answer.get("questionNumber", 0) or 0): answer
            for answer in result.get("answers", [])
            if isinstance(answer, dict)
        }

        for question_number in range(1, total_questions + 1):
            total_question_count += 1
            expected_options = record["selectedAnswers"].get(question_number, [])
            expected_state = record["questionStates"].get(question_number, "blank")
            actual_answer = answers_by_question.get(question_number, {})
            actual_state = str(actual_answer.get("state", "blank") or "blank").lower()
            actual_option = (
                str(actual_answer.get("selectedOption", "") or "").upper() or None
            )

            if expected_state == "filled":
                total_filled_questions += 1
                if expected_options:
                    option = expected_options[0]
                    option_totals[option] = option_totals.get(option, 0) + 1
                    if actual_state == "filled" and actual_option == option:
                        matched_filled_questions += 1
                        option_hits[option] = option_hits.get(option, 0) + 1
                    if actual_state == "filled" and actual_option == option:
                        exact_question_matches += 1
                    else:
                        failures.append(
                            build_failure(
                                record=record,
                                result=result,
                                question_number=question_number,
                                expected_state=expected_state,
                                expected_options=expected_options,
                                actual_state=actual_state,
                                actual_option=actual_option,
                            )
                        )
                else:
                    failures.append(
                        build_failure(
                            record=record,
                            result=result,
                            question_number=question_number,
                            expected_state=expected_state,
                            expected_options=expected_options,
                            actual_state=actual_state,
                            actual_option=actual_option,
                        )
                    )
            elif expected_state == "blank":
                total_blank_questions += 1
                if actual_state == "blank":
                    matched_blank_questions += 1
                    exact_question_matches += 1
                else:
                    failures.append(
                        build_failure(
                            record=record,
                            result=result,
                            question_number=question_number,
                            expected_state=expected_state,
                            expected_options=expected_options,
                            actual_state=actual_state,
                            actual_option=actual_option,
                        )
                    )
            else:
                total_review_questions += 1
                if actual_state in {"multiple", "ambiguous"}:
                    matched_review_questions += 1
                    exact_question_matches += 1
                else:
                    failures.append(
                        build_failure(
                            record=record,
                            result=result,
                            question_number=question_number,
                            expected_state=expected_state,
                            expected_options=expected_options,
                            actual_state=actual_state,
                            actual_option=actual_option,
                        )
                    )

    evaluated_images = max(1, len(image_records))
    per_option = {
        option: {
            "total": total,
            "hits": option_hits.get(option, 0),
            "accuracy": round(option_hits.get(option, 0) / total, 4) if total else 0.0,
        }
        for option, total in sorted(option_totals.items())
    }

    return {
        "identity": {
            "recognizedCount": recognized_count,
            "recognizedRate": round(recognized_count / evaluated_images, 4),
        },
        "answers": {
            "exactQuestionAccuracy": round(
                exact_question_matches / max(1, total_question_count), 4
            ),
            "filledQuestionAccuracy": round(
                matched_filled_questions / max(1, total_filled_questions), 4
            ),
            "blankRecall": round(
                matched_blank_questions / max(1, total_blank_questions), 4
            ),
            "reviewRecall": round(
                matched_review_questions / max(1, total_review_questions), 4
            ),
            "perOption": per_option,
        },
        "counts": {
            "averageDetected": round(total_detected / evaluated_images, 2),
            "averageBlank": round(total_blank / evaluated_images, 2),
            "averageReview": round(total_review / evaluated_images, 2),
            "outOfBoundsMarks": out_of_bounds_marks,
        },
        "failures": failures[:200],
    }


def print_record_progress(stage: str):
    def _callback(current: int, total: int, record: dict[str, Any]) -> None:
        image_path = Path(str(record.get("path", "") or "")).name
        kind = str(record.get("kind", "") or "")
        print(f"[{stage}] Procesando imagen {current}/{total}: {image_path} ({kind})")

    return _callback


def build_failure(
    *,
    record: dict[str, Any],
    result: dict[str, Any],
    question_number: int,
    expected_state: str,
    expected_options: list[str],
    actual_state: str,
    actual_option: Optional[str],
) -> dict[str, Any]:
    return {
        "imageKind": record["kind"],
        "sampleId": record["sampleId"],
        "sheetId": record["sheetId"],
        "imagePath": str(record["path"]),
        "questionNumber": question_number,
        "expectedState": expected_state,
        "expectedOptions": expected_options,
        "actualState": actual_state,
        "actualOption": actual_option,
        "recognizedExamSheetId": result.get("recognizedExamSheetId"),
        "identityConfidence": result.get("identityConfidence"),
        "alignmentConfidence": result.get("debug", {}).get("alignmentConfidence"),
    }


if __name__ == "__main__":
    main()

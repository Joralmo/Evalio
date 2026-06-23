from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.analyzer import OmrAnalyzer  # noqa: E402
from app.schemas import AnswerKeyEntry, ExamSessionConfigEntry, ExamSheetEntry  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Evalúa capturas reales etiquetadas contra el pipeline OMR.",
    )
    parser.add_argument("--manifest", required=True, help="Ruta a un manifest de capturas reales.")
    parser.add_argument("--detector-mode", default="hybrid_ml", choices=("classic", "hybrid_ml", "auto"))
    parser.add_argument("--registry", default=None, help="Ruta opcional al model_registry.json.")
    parser.add_argument("--output-report", default=None, help="Ruta opcional del reporte JSON.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    manifest_path = Path(args.manifest).resolve()
    raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("El manifest real debe ser un objeto JSON.")
    samples = raw.get("samples")
    if not isinstance(samples, list) or not samples:
        raise ValueError("El manifest real no contiene muestras.")

    analyzer = OmrAnalyzer(detector_mode=args.detector_mode, model_registry_path=args.registry)
    results = []
    recognized = 0

    for sample in samples:
        if not isinstance(sample, dict):
            continue
        image_path = Path(str(sample.get("imagePath", "") or "")).resolve()
        result = analyzer.analyze(
            image_bytes=image_path.read_bytes(),
            total_questions=int(sample.get("totalQuestions", 0) or 0),
            options_count=int(sample.get("optionsCount", 0) or 0),
            template_type=str(sample.get("templateType", "STANDARD_V1") or "STANDARD_V1"),
            is_normalized_input=bool(sample.get("isNormalized", False)),
            session_config=ExamSessionConfigEntry.from_json(sample["sessionConfig"])
            if isinstance(sample.get("sessionConfig"), dict)
            else None,
            answer_key=[
                AnswerKeyEntry.from_json(item)
                for item in sample.get("answerKey", [])
                if isinstance(item, dict)
            ],
            exam_sheets=[
                ExamSheetEntry.from_json(item)
                for item in sample.get("examSheets", [])
                if isinstance(item, dict)
            ],
        )
        expected_sheet_id = str(sample.get("expectedExamSheetId", "") or "")
        if expected_sheet_id and result.get("recognizedExamSheetId") == expected_sheet_id:
            recognized += 1
        results.append(
            {
                "imagePath": str(image_path),
                "expectedExamSheetId": expected_sheet_id or None,
                "recognizedExamSheetId": result.get("recognizedExamSheetId"),
                "identityConfidence": result.get("identityConfidence"),
                "detectedCount": result.get("detectedCount"),
                "blankCount": result.get("blankCount"),
                "ambiguousCount": result.get("ambiguousCount"),
                "multipleCount": result.get("multipleCount"),
                "correctCount": result.get("correctCount"),
                "incorrectCount": result.get("incorrectCount"),
                "detectorMode": result.get("detectorMode"),
                "stageConfidences": result.get("stageConfidences"),
                "failureStage": result.get("failureStage"),
                "reviewReasons": result.get("reviewReasons"),
            }
        )

    report = {
        "manifest": str(manifest_path),
        "sampleCount": len(results),
        "recognizedRate": (recognized / len(results)) if results else 0.0,
        "results": results,
    }
    output_path = (
        Path(args.output_report).resolve()
        if args.output_report
        else manifest_path.parent / "real_evaluation_report.json"
    )
    output_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Evaluación real guardada en: {output_path}")


if __name__ == "__main__":
    main()

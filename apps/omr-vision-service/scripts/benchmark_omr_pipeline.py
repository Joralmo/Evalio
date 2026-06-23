from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.analyzer import OmrAnalyzer  # noqa: E402
from scripts.evaluate_synthetic_omr import (  # noqa: E402
    collect_image_records,
    evaluate_records,
    parse_session_config,
    build_exam_sheets,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Compara el pipeline OMR clásico vs híbrido sobre uno o más manifests sintéticos.",
    )
    parser.add_argument("--manifest", action="append", required=True, help="Manifest sintético. Repetible.")
    parser.add_argument("--images", choices=("clean", "augmented", "all"), default="all")
    parser.add_argument("--registry", default=None, help="Ruta opcional al model_registry.json.")
    parser.add_argument("--output-report", default=None, help="Ruta opcional del reporte JSON.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    results: list[dict[str, object]] = []
    for manifest_value in args.manifest:
        manifest_path = Path(manifest_value).resolve()
        print(f"[benchmark] Leyendo manifest: {manifest_path}")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if not isinstance(manifest, dict):
            raise ValueError("El manifest debe ser un objeto JSON.")
        dataset_root = manifest_path.parent
        template_type = str(manifest.get("templateType", "STANDARD_V1") or "STANDARD_V1")
        total_questions = int(manifest.get("totalQuestions", 0) or 0)
        options_count = int(manifest.get("optionsCount", 0) or 0)
        session_config = parse_session_config(manifest.get("sessionConfig"))
        samples = manifest.get("samples")
        if not isinstance(samples, list) or not samples:
            continue
        exam_sheets = build_exam_sheets(samples)
        image_records = collect_image_records(dataset_root, samples, args.images)

        classic_report = evaluate_records(
            analyzer=OmrAnalyzer(detector_mode="classic", model_registry_path=args.registry),
            image_records=image_records,
            exam_sheets=exam_sheets,
            template_type=template_type,
            total_questions=total_questions,
            options_count=options_count,
            session_config=session_config,
            progress_callback=print_record_progress("benchmark:classic"),
        )
        print(
            f"[benchmark] Classic listo | recognizedRate={classic_report['identity']['recognizedRate']:.2%} | exactAccuracy={classic_report['answers']['exactQuestionAccuracy']:.2%}"
        )
        hybrid_report = evaluate_records(
            analyzer=OmrAnalyzer(detector_mode="hybrid_ml", model_registry_path=args.registry),
            image_records=image_records,
            exam_sheets=exam_sheets,
            template_type=template_type,
            total_questions=total_questions,
            options_count=options_count,
            session_config=session_config,
            progress_callback=print_record_progress("benchmark:hybrid"),
        )
        print(
            f"[benchmark] Hybrid listo | recognizedRate={hybrid_report['identity']['recognizedRate']:.2%} | exactAccuracy={hybrid_report['answers']['exactQuestionAccuracy']:.2%}"
        )
        results.append(
            {
                "manifest": str(manifest_path),
                "templateType": template_type,
                "classic": classic_report,
                "hybrid": hybrid_report,
            }
        )

    report = {"benchmarks": results}
    if args.output_report:
        output_path = Path(args.output_report).resolve()
    else:
        output_path = Path(args.manifest[0]).resolve().parent / "benchmark_report.json"
    output_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Benchmark guardado en: {output_path}")


def print_record_progress(stage: str):
    def _callback(current: int, total: int, record: dict[str, object]) -> None:
        image_path = Path(str(record.get("path", "") or "")).name
        kind = str(record.get("kind", "") or "")
        print(f"[{stage}] Procesando imagen {current}/{total}: {image_path} ({kind})")

    return _callback


if __name__ == "__main__":
    main()

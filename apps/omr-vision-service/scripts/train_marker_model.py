from __future__ import annotations

import argparse
from pathlib import Path
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.ml.marker_model import MarkerPatchModel  # noqa: E402
from app.ml.registry import register_model  # noqa: E402
from app.ml.training_data import build_marker_training_samples_from_manifest, load_manifest  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Entrena un clasificador de parches para detectar cuadros de alineación OMR.",
    )
    parser.add_argument("--manifest", action="append", required=True, help="Manifest sintético. Repetible.")
    parser.add_argument("--images", choices=("clean", "augmented", "all"), default="all")
    parser.add_argument("--output", required=True, help="Ruta del modelo JSON resultante.")
    parser.add_argument("--registry", default=None, help="Ruta opcional del model_registry.json a actualizar.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    samples = []
    summaries = []

    for manifest_value in args.manifest:
        print(f"[marker] Leyendo manifest: {Path(manifest_value).resolve()}")
        manifest = load_manifest(manifest_value)
        manifest_samples, summary = build_marker_training_samples_from_manifest(
            manifest,
            images=args.images,
            progress_callback=print_record_progress("marker"),
        )
        samples.extend(manifest_samples)
        summaries.append(summary)
        print(
            f"[marker] Muestras acumuladas: {len(samples)} | positivos: {summary.get('positiveCount')} | negativos: {summary.get('negativeCount')}"
        )

    print(f"[marker] Entrenando modelo con {len(samples)} muestras...")
    model = MarkerPatchModel.train(
        samples=samples,
        training_summary={
            "manifests": args.manifest,
            "imageMode": args.images,
            "sourceSummaries": summaries,
            "sampleCount": len(samples),
        },
    )
    output_path = Path(args.output).resolve()
    model.save(output_path)
    print(f"Modelo de markers guardado en: {output_path}")

    if args.registry:
        register_model(
            registry_path=args.registry,
            stage="marker",
            model_path=output_path,
            version=model.version,
            extra={"kind": "marker_patch_classifier"},
        )
        print(f"Registro actualizado: {Path(args.registry).resolve()}")


def print_record_progress(stage: str):
    def _callback(current: int, total: int, record: dict[str, object]) -> None:
        image_path = Path(str(record.get("imagePath", "") or "")).name
        kind = str(record.get("kind", "") or "")
        print(f"[{stage}] Procesando imagen {current}/{total}: {image_path} ({kind})")

    return _callback


if __name__ == "__main__":
    main()

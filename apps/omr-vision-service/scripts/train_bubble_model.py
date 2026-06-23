from __future__ import annotations

import argparse
from pathlib import Path
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.ml.bubble_model import BubbleFillModel  # noqa: E402
from app.ml.registry import register_model  # noqa: E402
from app.ml.training_data import (  # noqa: E402
    build_bubble_image_training_samples_from_manifest,
    build_bubble_training_samples_from_manifest,
    load_manifest,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Entrena un modelo de clasificación de burbujas OMR a partir de manifests sintéticos.",
    )
    parser.add_argument("--manifest", action="append", required=True, help="Manifest sintético. Repetible.")
    parser.add_argument("--images", choices=("clean", "augmented", "all"), default="all")
    parser.add_argument("--backend", choices=("micro_cnn", "gaussian"), default="micro_cnn")
    parser.add_argument("--input-size", type=int, default=32, help="Tamaño cuadrado del crop para micro_cnn.")
    parser.add_argument("--epochs", type=int, default=18, help="Epochs para micro_cnn.")
    parser.add_argument("--batch-size", type=int, default=24, help="Batch size para micro_cnn.")
    parser.add_argument("--learning-rate", type=float, default=0.003, help="Learning rate para micro_cnn.")
    parser.add_argument("--weight-decay", type=float, default=0.0001, help="Weight decay L2 para micro_cnn.")
    parser.add_argument("--seed", type=int, default=17, help="Semilla reproducible para micro_cnn.")
    parser.add_argument("--output", required=True, help="Ruta del modelo JSON resultante.")
    parser.add_argument("--registry", default=None, help="Ruta opcional del model_registry.json a actualizar.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    samples = []
    summaries = []

    for manifest_value in args.manifest:
        print(f"[bubble] Leyendo manifest: {Path(manifest_value).resolve()}")
        manifest = load_manifest(manifest_value)
        if args.backend == "micro_cnn":
            manifest_samples, summary = build_bubble_image_training_samples_from_manifest(
                manifest,
                images=args.images,
                input_size=args.input_size,
                progress_callback=print_record_progress("bubble"),
            )
        else:
            manifest_samples, summary = build_bubble_training_samples_from_manifest(
                manifest,
                images=args.images,
                progress_callback=print_record_progress("bubble"),
            )
        samples.extend(manifest_samples)
        summaries.append(summary)
        print(
            f"[bubble] Muestras acumuladas: {len(samples)} | clases: {summary.get('classCounts')}"
        )

    print(f"[bubble] Entrenando modelo {args.backend} con {len(samples)} muestras...")
    training_summary = {
        "backend": args.backend,
        "manifests": args.manifest,
        "imageMode": args.images,
        "sourceSummaries": summaries,
        "sampleCount": len(samples),
    }
    if args.backend == "micro_cnn":
        model = BubbleFillModel.train_micro_cnn(
            samples=samples,
            input_size=args.input_size,
            epochs=args.epochs,
            batch_size=args.batch_size,
            learning_rate=args.learning_rate,
            weight_decay=args.weight_decay,
            seed=args.seed,
            training_summary=training_summary,
        )
    else:
        model = BubbleFillModel.train(
            samples=samples,
            training_summary=training_summary,
        )
    output_path = Path(args.output).resolve()
    model.save(output_path)
    print(f"Modelo de burbujas guardado en: {output_path}")

    if args.registry:
        register_model(
            registry_path=args.registry,
            stage="bubble",
            model_path=output_path,
            version=model.version,
            extra={"kind": "bubble_fill_classifier"},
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

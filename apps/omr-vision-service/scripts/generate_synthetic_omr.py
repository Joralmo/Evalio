from __future__ import annotations

import argparse
from pathlib import Path
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.synthetic_dataset import generate_dataset  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Genera una plantilla OMR sintetica y muestras marcadas aleatoriamente para calibracion.",
    )
    parser.add_argument(
        "--output-dir",
        default=str(PROJECT_ROOT / "data" / "synthetic-omr-20"),
        help="Directorio donde se guardaran plantilla, imagenes y manifest.",
    )
    parser.add_argument(
        "--count",
        type=int,
        default=100,
        help="Cantidad de hojas sinteticas base a generar.",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Seed para reproducibilidad.",
    )
    parser.add_argument(
        "--total-questions",
        type=int,
        default=20,
        help="Numero total de preguntas de la plantilla.",
    )
    parser.add_argument(
        "--options-count",
        type=int,
        default=4,
        help="Numero de opciones por pregunta.",
    )
    parser.add_argument(
        "--augmented-variants",
        type=int,
        default=2,
        help="Cuantas versiones aumentadas generar por cada hoja base.",
    )
    parser.add_argument(
        "--blank-probability",
        type=float,
        default=0.08,
        help="Probabilidad de dejar una pregunta en blanco.",
    )
    parser.add_argument(
        "--multiple-probability",
        type=float,
        default=0.04,
        help="Probabilidad de marcar multiples opciones en una pregunta.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    output_dir = Path(args.output_dir).resolve()
    manifest = generate_dataset(
        output_dir=output_dir,
        sample_count=max(1, args.count),
        seed=args.seed,
        total_questions=max(1, args.total_questions),
        options_count=max(2, min(5, args.options_count)),
        augmented_variants=max(0, args.augmented_variants),
        blank_probability=max(0.0, min(0.95, args.blank_probability)),
        multiple_probability=max(0.0, min(0.4, args.multiple_probability)),
    )
    print("Plantilla sintetica generada.")
    print(f"Directorio: {output_dir}")
    print(f"Plantilla vacia: {manifest['template']['blankImage']}")
    print(f"Muestras: {manifest['sampleCount']}")
    print(f"Variantes aumentadas por muestra: {manifest['augmentedVariants']}")
    print(f"Manifest: {output_dir / 'manifest.json'}")


if __name__ == "__main__":
    main()

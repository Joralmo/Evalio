from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.omr.synthetic_dataset import build_augmentation_config, generate_dataset  # noqa: E402
from app.schemas import ExamSessionConfigEntry  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Genera una plantilla OMR sintetica y muestras marcadas aleatoriamente para calibracion.",
    )
    parser.add_argument(
        "--template-type",
        default="STANDARD_V1",
        help="Plantilla a generar: STANDARD_V1, SIMULACRO_ICFES_V1 o SIMULACRO_ICFES_V2_VERTICAL.",
    )
    parser.add_argument(
        "--session-config-file",
        default=None,
        help="Ruta a un JSON con la sessionConfig normalizada. Obligatorio para las plantillas de simulacro.",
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
        "--barcode-format",
        choices=("code39", "qr"),
        default="code39",
        help="Formato del identificador de hoja en el header sintetico.",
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
    parser.add_argument(
        "--augmentation-profile",
        choices=("standard", "extreme"),
        default="standard",
        help="Perfil de augmentacion para las variantes aumentadas.",
    )
    parser.add_argument(
        "--shadow-probability",
        type=float,
        default=None,
        help="Override de la probabilidad de sombras asimetricas.",
    )
    parser.add_argument(
        "--glare-probability",
        type=float,
        default=None,
        help="Override de la probabilidad de reflejos especulares.",
    )
    parser.add_argument(
        "--smudge-probability",
        type=float,
        default=None,
        help="Override de la probabilidad de smudges y rayones.",
    )
    parser.add_argument(
        "--mark-artifact-probability",
        type=float,
        default=None,
        help="Override de la probabilidad de cruces y rayones fuera del centro.",
    )
    parser.add_argument(
        "--optical-distortion-probability",
        type=float,
        default=None,
        help="Override de la probabilidad de distorsion optica radial.",
    )
    parser.add_argument(
        "--barrel-distortion-max",
        type=float,
        default=None,
        help="Intensidad maxima de distorsion tipo barril.",
    )
    parser.add_argument(
        "--jpeg-quality-min",
        type=int,
        default=None,
        help="Calidad JPEG minima para la recompresion de variantes aumentadas.",
    )
    parser.add_argument(
        "--jpeg-quality-max",
        type=int,
        default=None,
        help="Calidad JPEG maxima para la recompresion de variantes aumentadas.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    output_dir = Path(args.output_dir).resolve()
    session_config = load_session_config(args.session_config_file)
    augmentation_config = build_augmentation_config(
        profile=args.augmentation_profile,
        shadow_probability=args.shadow_probability,
        glare_probability=args.glare_probability,
        smudge_probability=args.smudge_probability,
        mark_artifact_probability=args.mark_artifact_probability,
        optical_distortion_probability=args.optical_distortion_probability,
        barrel_distortion_max=args.barrel_distortion_max,
        jpeg_quality_min=args.jpeg_quality_min,
        jpeg_quality_max=args.jpeg_quality_max,
    )
    manifest = generate_dataset(
        output_dir=output_dir,
        sample_count=max(1, args.count),
        seed=args.seed,
        total_questions=max(1, args.total_questions),
        options_count=max(2, min(8, args.options_count)),
        template_type=str(args.template_type or "STANDARD_V1").strip().upper(),
        session_config=session_config,
        barcode_format=args.barcode_format,
        augmented_variants=max(0, args.augmented_variants),
        blank_probability=max(0.0, min(0.95, args.blank_probability)),
        multiple_probability=max(0.0, min(0.4, args.multiple_probability)),
        augmentation_config=augmentation_config,
        progress_callback=print_generation_progress,
    )
    print("Plantilla sintetica generada.")
    print(f"Directorio: {output_dir}")
    print(f"Plantilla vacia: {manifest['template']['blankImage']}")
    print(f"Muestras: {manifest['sampleCount']}")
    print(f"Variantes aumentadas por muestra: {manifest['augmentedVariants']}")
    print(f"Formato de barcode: {manifest['barcodeFormat']}")
    print(f"Perfil de augmentacion: {manifest['augmentationConfig']['profile']}")
    print(f"Manifest: {output_dir / 'manifest.json'}")


def print_generation_progress(current: int, total: int, sheet: object) -> None:
    sample_id = getattr(sheet, "sample_id", "")
    print(f"[dataset] Generando muestra {current}/{total}: {sample_id}")


def load_session_config(path_value: str | None) -> ExamSessionConfigEntry | None:
    if not path_value:
        return None

    raw = json.loads(Path(path_value).read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("El archivo de sessionConfig debe contener un objeto JSON.")

    return ExamSessionConfigEntry.from_json(raw)


if __name__ == "__main__":
    main()

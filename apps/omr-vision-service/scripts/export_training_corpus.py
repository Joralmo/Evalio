from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

import cv2


PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.ml.training_data import (  # noqa: E402
    build_template_for_manifest_image,
    compute_measurements_for_record,
    iterate_manifest_images,
    load_manifest,
    resolve_question_state,
    resolve_selected_answers,
)
from app.omr.analyzer import extract_square_patch, localize_barcode_roi  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Exporta un corpus de entrenamiento OMR desde manifests sintéticos.",
    )
    parser.add_argument(
        "--manifest",
        action="append",
        required=True,
        help="Ruta a un manifest.json generado por generate_synthetic_omr.py. Repetible.",
    )
    parser.add_argument(
        "--output-dir",
        required=True,
        help="Directorio de salida del corpus exportado.",
    )
    parser.add_argument(
        "--images",
        choices=("clean", "augmented", "all"),
        default="all",
        help="Qué imágenes exportar del manifest.",
    )
    parser.add_argument(
        "--export-crops",
        action="store_true",
        help="Si se activa, guarda también crops de barcode y burbujas.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    markers_path = output_dir / "markers.jsonl"
    barcode_path = output_dir / "barcode.jsonl"
    bubbles_path = output_dir / "bubbles.jsonl"
    marker_lines: list[str] = []
    barcode_lines: list[str] = []
    bubble_lines: list[str] = []
    bubble_crop_dir = output_dir / "bubbles"
    barcode_crop_dir = output_dir / "barcode"

    for manifest_value in args.manifest:
        manifest = load_manifest(manifest_value)
        for record in iterate_manifest_images(manifest, images=args.images):
            template = build_template_for_manifest_image(record)
            template_image_path = Path(record["imagePath"]).resolve()
            image = cv2.imread(str(template_image_path), cv2.IMREAD_GRAYSCALE)
            if image is None:
                continue

            for name, point in template.reference_centers.items():
                marker_lines.append(
                    json.dumps(
                        {
                            "imagePath": str(template_image_path),
                            "templateType": template.template_type,
                            "cornerName": name,
                            "center": {"x": round(point[0] * 4.0, 4), "y": round(point[1] * 4.0, 4)},
                        },
                        ensure_ascii=False,
                    )
                )

            localization = localize_barcode_roi(
                warped_gray=image,
                template=template,
                detector_mode="classic",
                barcode_model=None,
            )
            barcode_entry = {
                "imagePath": str(template_image_path),
                "templateType": template.template_type,
                "barcodeValue": str(record["sample"].get("barcodeValue", "") or ""),
                "bbox": {
                    "x0": localization.x0,
                    "y0": localization.y0,
                    "x1": localization.x1,
                    "y1": localization.y1,
                },
            }
            if args.export_crops:
                barcode_crop_dir.mkdir(parents=True, exist_ok=True)
                crop_filename = f"{record['sample']['sampleId']}_{record['kind']}.png"
                crop_path = barcode_crop_dir / crop_filename
                roi = image[localization.y0:localization.y1, localization.x0:localization.x1]
                cv2.imwrite(str(crop_path), roi)
                barcode_entry["cropPath"] = str(crop_path)
            barcode_lines.append(json.dumps(barcode_entry, ensure_ascii=False))

            _template, _warped_gray, measurements_by_question, _perspective = compute_measurements_for_record(record)
            for question_number, measurements in measurements_by_question.items():
                question_state = resolve_question_state(record["sample"], question_number)
                selected_answers = set(resolve_selected_answers(record["sample"], question_number))
                for measurement in measurements:
                    if question_state == "filled":
                        label = "filled" if measurement.bubble.option in selected_answers else "empty"
                    elif question_state in {"multiple", "ambiguous"}:
                        label = "uncertain" if measurement.bubble.option in selected_answers else "empty"
                    else:
                        label = "empty"

                    bubble_entry = {
                        "imagePath": str(template_image_path),
                        "templateType": template.template_type,
                        "questionNumber": question_number,
                        "option": measurement.bubble.option,
                        "label": label,
                        "center": {
                            "x": round(measurement.center_x, 4),
                            "y": round(measurement.center_y, 4),
                        },
                        "radius": round(measurement.radius, 4),
                    }
                    if args.export_crops:
                        label_dir = bubble_crop_dir / label
                        label_dir.mkdir(parents=True, exist_ok=True)
                        crop = extract_square_patch(
                            image,
                            center_x=measurement.center_x,
                            center_y=measurement.center_y,
                            radius=measurement.radius * 1.65,
                        )
                        crop_name = (
                            f"{record['sample']['sampleId']}_{record['kind']}_q{question_number:03d}_{measurement.bubble.option}.png"
                        )
                        crop_path = label_dir / crop_name
                        cv2.imwrite(str(crop_path), crop)
                        bubble_entry["cropPath"] = str(crop_path)
                    bubble_lines.append(json.dumps(bubble_entry, ensure_ascii=False))

    markers_path.write_text("\n".join(marker_lines) + ("\n" if marker_lines else ""), encoding="utf-8")
    barcode_path.write_text("\n".join(barcode_lines) + ("\n" if barcode_lines else ""), encoding="utf-8")
    bubbles_path.write_text("\n".join(bubble_lines) + ("\n" if bubble_lines else ""), encoding="utf-8")

    print("Corpus exportado.")
    print(f"Markers: {markers_path}")
    print(f"Barcode: {barcode_path}")
    print(f"Bubbles: {bubbles_path}")


if __name__ == "__main__":
    main()

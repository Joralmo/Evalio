from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Callable, Iterable, Optional

import cv2
import numpy as np

from ..omr.analyzer import (
    BubbleMeasurement,
    build_difference_map,
    detect_and_warp_document,
    extract_square_patch,
    localize_barcode_roi,
    measure_bubbles,
    normalize_document_lighting,
)
from ..omr.synthetic_dataset import render_blank_answer_layer
from ..omr.template import REFERENCE_MARK_SIZE, SheetTemplate, build_template
from ..schemas import ExamSessionConfigEntry
from .barcode_model import build_barcode_feature_vector
from .bubble_crops import prepare_bubble_crop
from .bubble_model import build_bubble_feature_vector
from .marker_model import build_marker_feature_vector


def load_manifest(path: str | Path) -> dict[str, Any]:
    manifest_path = Path(path).resolve()
    raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("El manifest debe ser un objeto JSON.")
    raw["_manifestPath"] = str(manifest_path)
    raw["_datasetRoot"] = str(manifest_path.parent)
    return raw


def parse_session_config(raw: Any) -> Optional[ExamSessionConfigEntry]:
    if not isinstance(raw, dict):
        return None
    return ExamSessionConfigEntry.from_json(raw)


def iterate_manifest_images(
    manifest: dict[str, Any],
    *,
    images: str = "all",
) -> Iterable[dict[str, Any]]:
    dataset_root_value = str(manifest.get("_datasetRoot", "") or "").strip()
    dataset_root = (
        Path(dataset_root_value).resolve()
        if dataset_root_value
        else Path.cwd().resolve()
    )
    samples = manifest.get("samples", [])
    if not isinstance(samples, list):
        return []

    for sample in samples:
        if not isinstance(sample, dict):
            continue
        base = {
            "sample": sample,
            "templateType": str(manifest.get("templateType", "STANDARD_V1") or "STANDARD_V1"),
            "totalQuestions": int(manifest.get("totalQuestions", 0) or 0),
            "optionsCount": int(manifest.get("optionsCount", 0) or 0),
            "sessionConfig": parse_session_config(manifest.get("sessionConfig")),
        }
        clean_image = sample.get("cleanImage")
        if images in {"clean", "all"} and clean_image:
            yield {
                **base,
                "kind": "clean",
                "imagePath": str((dataset_root / str(clean_image)).resolve()),
            }
        augmented_images = sample.get("augmentedImages")
        if images in {"augmented", "all"} and isinstance(augmented_images, list):
            for item in augmented_images:
                if not isinstance(item, dict) or not item.get("path"):
                    continue
                yield {
                    **base,
                    "kind": "augmented",
                    "augmentation": item.get("augmentation"),
                    "imagePath": str((dataset_root / str(item["path"])).resolve()),
                }


def build_template_for_manifest_image(record: dict[str, Any]) -> SheetTemplate:
    return build_template(
        int(record["totalQuestions"]),
        int(record["optionsCount"]),
        template_type=str(record["templateType"]),
        session_config=record.get("sessionConfig"),
    )


def compute_measurements_for_record(
    record: dict[str, Any],
) -> tuple[SheetTemplate, np.ndarray, dict[int, list[BubbleMeasurement]], dict[str, Any]]:
    template = build_template_for_manifest_image(record)
    image_path = Path(str(record["imagePath"])).resolve()
    image = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError(f"No fue posible leer la imagen {image_path}.")
    grayscale = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    perspective = detect_and_warp_document(grayscale, template, is_normalized_input=False)
    blank_layer = render_blank_answer_layer(template=template, scale=4.0)
    difference_map = build_difference_map(
        warped_gray=perspective["warped_gray"],
        reference_answer_layer=blank_layer,
    )
    measurements = measure_bubbles(
        warped_gray=perspective["warped_gray"],
        difference_gray=difference_map["difference_gray"],
        difference_binary=difference_map["difference_binary"],
        template=template,
    )
    return template, perspective["warped_gray"], measurements, perspective


def resolve_question_state(sample: dict[str, Any], question_number: int) -> str:
    raw = sample.get("questionStates", {})
    if not isinstance(raw, dict):
        return "blank"
    return str(raw.get(str(question_number), "blank") or "blank").strip().lower()


def resolve_selected_answers(sample: dict[str, Any], question_number: int) -> list[str]:
    raw = sample.get("selectedAnswers", {})
    if not isinstance(raw, dict):
        return []
    options = raw.get(str(question_number), [])
    if not isinstance(options, list):
        return []
    return [
        str(option or "").upper()
        for option in options
        if str(option or "").strip()
    ]


def build_bubble_training_samples_from_manifest(
    manifest: dict[str, Any],
    *,
    images: str = "all",
    progress_callback: Optional[Callable[[int, int, dict[str, Any]], None]] = None,
) -> tuple[list[tuple[list[float], str]], dict[str, Any]]:
    samples: list[tuple[list[float], str]] = []
    template_counts: dict[str, int] = {}
    state_counts: dict[str, int] = {"filled": 0, "empty": 0, "uncertain": 0}
    records = list(iterate_manifest_images(manifest, images=images))
    total_records = len(records)

    for index, record in enumerate(records, start=1):
        if progress_callback is not None:
            progress_callback(index, total_records, record)
        template, _warped_gray, measurements_by_question, _perspective = compute_measurements_for_record(record)
        sample = record["sample"]
        template_counts[template.template_type] = template_counts.get(template.template_type, 0) + 1

        for question_number, measurements in measurements_by_question.items():
            question_state = resolve_question_state(sample, question_number)
            selected_answers = resolve_selected_answers(sample, question_number)
            selected_set = set(selected_answers)
            for measurement in measurements:
                label = resolve_bubble_label(
                    question_state=question_state,
                    selected_options=selected_set,
                    option=measurement.bubble.option,
                )

                samples.append(
                    (
                        build_bubble_feature_vector(
                            measurement=measurement,
                            template_type=template.template_type,
                        ),
                        label,
                    )
                )
                state_counts[label] = state_counts.get(label, 0) + 1

    summary = {
        "source": "synthetic_manifest",
        "imageMode": images,
        "templateCounts": template_counts,
        "classCounts": state_counts,
        "sampleCount": len(samples),
    }
    return samples, summary


def build_bubble_image_training_samples_from_manifest(
    manifest: dict[str, Any],
    *,
    images: str = "all",
    input_size: int = 32,
    progress_callback: Optional[Callable[[int, int, dict[str, Any]], None]] = None,
) -> tuple[list[tuple[np.ndarray, str]], dict[str, Any]]:
    samples: list[tuple[np.ndarray, str]] = []
    template_counts: dict[str, int] = {}
    state_counts: dict[str, int] = {"filled": 0, "empty": 0, "uncertain": 0}
    records = list(iterate_manifest_images(manifest, images=images))
    total_records = len(records)

    for index, record in enumerate(records, start=1):
        if progress_callback is not None:
            progress_callback(index, total_records, record)
        template, warped_gray, measurements_by_question, _perspective = compute_measurements_for_record(record)
        sample = record["sample"]
        template_counts[template.template_type] = template_counts.get(template.template_type, 0) + 1

        for question_number, measurements in measurements_by_question.items():
            question_state = resolve_question_state(sample, question_number)
            selected_set = set(resolve_selected_answers(sample, question_number))
            for measurement in measurements:
                label = resolve_bubble_label(
                    question_state=question_state,
                    selected_options=selected_set,
                    option=measurement.bubble.option,
                )
                samples.append(
                    (
                        prepare_bubble_crop(
                            warped_gray=warped_gray,
                            measurement=measurement,
                            input_size=input_size,
                        ),
                        label,
                    )
                )
                state_counts[label] = state_counts.get(label, 0) + 1

    summary = {
        "source": "synthetic_manifest",
        "imageMode": images,
        "templateCounts": template_counts,
        "classCounts": state_counts,
        "sampleCount": len(samples),
        "inputSize": int(input_size),
    }
    return samples, summary


def build_barcode_training_samples_from_manifest(
    manifest: dict[str, Any],
    *,
    images: str = "all",
    progress_callback: Optional[Callable[[int, int, dict[str, Any]], None]] = None,
) -> tuple[list[tuple[list[float], str]], dict[str, Any]]:
    samples: list[tuple[list[float], str]] = []
    positive_count = 0
    negative_count = 0
    records = list(iterate_manifest_images(manifest, images=images))
    total_records = len(records)

    for index, record in enumerate(records, start=1):
        if progress_callback is not None:
            progress_callback(index, total_records, record)
        template = build_template_for_manifest_image(record)
        image = cv2.imread(str(Path(record["imagePath"]).resolve()), cv2.IMREAD_GRAYSCALE)
        if image is None:
            continue
        perspective = detect_and_warp_document(image, template, is_normalized_input=False)
        warped_gray = perspective["warped_gray"]
        expected = localize_barcode_roi(
            warped_gray=warped_gray,
            template=template,
            detector_mode="classic",
            barcode_model=None,
        )
        positive_roi = normalize_document_lighting(
            warped_gray[expected.y0:expected.y1, expected.x0:expected.x1]
        )
        samples.append(
            (
                build_barcode_feature_vector(
                    roi_gray=positive_roi,
                    template_type=template.template_type,
                ),
                "barcode",
            )
        )
        positive_count += 1

        for candidate in generate_negative_barcode_windows(
            warped_gray=warped_gray,
            expected_window=expected,
        ):
            negative_roi = normalize_document_lighting(
                warped_gray[candidate["y0"]:candidate["y1"], candidate["x0"]:candidate["x1"]]
            )
            samples.append(
                (
                    build_barcode_feature_vector(
                        roi_gray=negative_roi,
                        template_type=template.template_type,
                    ),
                    "non_barcode",
                )
            )
            negative_count += 1

    summary = {
        "source": "synthetic_manifest",
        "imageMode": images,
        "positiveCount": positive_count,
        "negativeCount": negative_count,
        "sampleCount": len(samples),
    }
    return samples, summary


def resolve_bubble_label(
    *,
    question_state: str,
    selected_options: set[str],
    option: str,
) -> str:
    if question_state == "filled":
        return "filled" if option in selected_options else "empty"
    if question_state in {"multiple", "ambiguous"}:
        return "uncertain" if option in selected_options else "empty"
    return "empty"


def build_marker_training_samples_from_manifest(
    manifest: dict[str, Any],
    *,
    images: str = "all",
    progress_callback: Optional[Callable[[int, int, dict[str, Any]], None]] = None,
) -> tuple[list[tuple[list[float], str]], dict[str, Any]]:
    samples: list[tuple[list[float], str]] = []
    positive_count = 0
    negative_count = 0
    records = list(iterate_manifest_images(manifest, images=images))
    total_records = len(records)

    for index, record in enumerate(records, start=1):
        if progress_callback is not None:
            progress_callback(index, total_records, record)
        template = build_template_for_manifest_image(record)
        image = cv2.imread(str(Path(record["imagePath"]).resolve()), cv2.IMREAD_GRAYSCALE)
        if image is None:
            continue
        perspective = detect_and_warp_document(image, template, is_normalized_input=False)
        warped_gray = perspective["warped_gray"]
        patch_radius = REFERENCE_MARK_SIZE * 4.0 * 1.2

        for point in template.reference_centers.values():
            center_x = point[0] * 4.0
            center_y = point[1] * 4.0
            positive_patch = extract_square_patch(
                warped_gray,
                center_x=center_x,
                center_y=center_y,
                radius=patch_radius,
            )
            samples.append(
                    (
                        build_marker_feature_vector(
                            patch_gray=normalize_document_lighting(positive_patch),
                            template_type=template.template_type,
                        ),
                        "marker",
                    )
            )
            positive_count += 1

            for offset_x, offset_y in ((-36, 0), (36, 0), (0, -36), (0, 36)):
                negative_patch = extract_square_patch(
                    warped_gray,
                    center_x=center_x + offset_x,
                    center_y=center_y + offset_y,
                    radius=patch_radius,
                )
                samples.append(
                    (
                        build_marker_feature_vector(
                            patch_gray=normalize_document_lighting(negative_patch),
                            template_type=template.template_type,
                        ),
                        "non_marker",
                    )
                )
                negative_count += 1

    summary = {
        "source": "synthetic_manifest",
        "imageMode": images,
        "positiveCount": positive_count,
        "negativeCount": negative_count,
        "sampleCount": len(samples),
    }
    return samples, summary


def generate_negative_barcode_windows(
    *,
    warped_gray: np.ndarray,
    expected_window: Any,
) -> list[dict[str, int]]:
    width = expected_window.x1 - expected_window.x0
    height = expected_window.y1 - expected_window.y0
    windows: list[dict[str, int]] = []
    for shift_y in (-48, -28, 28, 48):
        for shift_x in (-56, -28, 28, 56):
            center_x = (expected_window.x0 + expected_window.x1) / 2 + shift_x
            center_y = (expected_window.y0 + expected_window.y1) / 2 + shift_y
            x0 = max(0, int(round(center_x - width / 2)))
            y0 = max(0, int(round(center_y - height / 2)))
            x1 = min(warped_gray.shape[1], x0 + width)
            y1 = min(warped_gray.shape[0], y0 + height)
            if x1 - x0 < width * 0.7 or y1 - y0 < height * 0.7:
                continue
            windows.append({"x0": x0, "y0": y0, "x1": x1, "y1": y1})
    return windows

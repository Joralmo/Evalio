from __future__ import annotations

from dataclasses import dataclass
import json
import math
from pathlib import Path
import random
from typing import Any, Optional

import cv2
import numpy as np

from .code39 import CODE39_PATTERNS
from .template import (
    BASE_PAGE_HEIGHT,
    BASE_PAGE_WIDTH,
    PAGE_MARGIN,
    REFERENCE_MARK_OFFSET,
    REFERENCE_MARK_SIZE,
    SHEET_BARCODE_FIELD_HEIGHT,
    SheetTemplate,
    build_template,
    option_labels,
)


DEFAULT_SCALE = 4.0


@dataclass(frozen=True)
class SyntheticSheet:
    sample_id: str
    sheet_id: str
    student_name: str
    student_code: str
    selected_answers: dict[int, list[str]]
    question_states: dict[int, str]


def generate_dataset(
    *,
    output_dir: Path,
    sample_count: int,
    seed: int,
    total_questions: int,
    options_count: int,
    augmented_variants: int,
    blank_probability: float,
    multiple_probability: float,
) -> dict[str, Any]:
    rng = random.Random(seed)
    output_dir.mkdir(parents=True, exist_ok=True)

    clean_dir = output_dir / "clean"
    augmented_dir = output_dir / "augmented"
    template_dir = output_dir / "template"
    clean_dir.mkdir(exist_ok=True)
    augmented_dir.mkdir(exist_ok=True)
    template_dir.mkdir(exist_ok=True)

    template = build_template(total_questions, options_count)
    blank_image = render_sheet(
        template=template,
        sheet=SyntheticSheet(
            sample_id="template_blank",
            sheet_id="TPL-20-BASE",
            student_name="Plantilla Base",
            student_code="0000",
            selected_answers={},
            question_states={},
        ),
        scale=DEFAULT_SCALE,
        rng=rng,
        include_marks=False,
    )
    blank_path = template_dir / "blank_template.png"
    cv2.imwrite(str(blank_path), blank_image)

    template_metadata = build_template_metadata(template=template, scale=DEFAULT_SCALE)
    write_json(template_dir / "template_metadata.json", template_metadata)

    samples: list[dict[str, Any]] = []

    for index in range(1, sample_count + 1):
        sheet = build_random_sheet(
            sample_index=index,
            total_questions=total_questions,
            options_count=options_count,
            blank_probability=blank_probability,
            multiple_probability=multiple_probability,
            rng=rng,
        )
        clean_image = render_sheet(
            template=template,
            sheet=sheet,
            scale=DEFAULT_SCALE,
            rng=rng,
            include_marks=True,
        )
        clean_filename = f"{sheet.sample_id}.png"
        clean_path = clean_dir / clean_filename
        cv2.imwrite(str(clean_path), clean_image)

        augmented_files: list[dict[str, Any]] = []
        for variant_index in range(1, augmented_variants + 1):
            augmented_image, augmentation = apply_augmentation(clean_image, rng=rng)
            augmented_filename = f"{sheet.sample_id}_aug_{variant_index:02d}.png"
            augmented_path = augmented_dir / augmented_filename
            cv2.imwrite(str(augmented_path), augmented_image)
            augmented_files.append(
                {
                    "path": relative_posix(augmented_path, output_dir),
                    "augmentation": augmentation,
                }
            )

        samples.append(
            {
                "sampleId": sheet.sample_id,
                "sheetId": sheet.sheet_id,
                "studentName": sheet.student_name,
                "studentCode": sheet.student_code,
                "selectedAnswers": {
                    str(question_number): options
                    for question_number, options in sheet.selected_answers.items()
                },
                "questionStates": {
                    str(question_number): state
                    for question_number, state in sheet.question_states.items()
                },
                "cleanImage": relative_posix(clean_path, output_dir),
                "augmentedImages": augmented_files,
            }
        )

    manifest = {
        "generatorVersion": "synthetic-omr/1.0",
        "seed": seed,
        "totalQuestions": total_questions,
        "optionsCount": options_count,
        "sampleCount": sample_count,
        "augmentedVariants": augmented_variants,
        "blankProbability": blank_probability,
        "multipleProbability": multiple_probability,
        "template": {
            "blankImage": relative_posix(blank_path, output_dir),
            "metadata": relative_posix(template_dir / "template_metadata.json", output_dir),
        },
        "samples": samples,
    }
    write_json(output_dir / "manifest.json", manifest)
    return manifest


def build_random_sheet(
    *,
    sample_index: int,
    total_questions: int,
    options_count: int,
    blank_probability: float,
    multiple_probability: float,
    rng: random.Random,
) -> SyntheticSheet:
    labels = option_labels(options_count)
    selected_answers: dict[int, list[str]] = {}
    question_states: dict[int, str] = {}

    for question_number in range(1, total_questions + 1):
        roll = rng.random()
        if roll < blank_probability:
            selected_answers[question_number] = []
            question_states[question_number] = "blank"
            continue
        if roll < blank_probability + multiple_probability:
            picked = sorted(rng.sample(labels, k=min(2, len(labels))))
            selected_answers[question_number] = picked
            question_states[question_number] = "multiple"
            continue

        picked = [rng.choice(labels)]
        selected_answers[question_number] = picked
        question_states[question_number] = "filled"

    return SyntheticSheet(
        sample_id=f"sample_{sample_index:04d}",
        sheet_id=f"SYN20-{sample_index:04d}",
        student_name=f"Student {sample_index:04d}",
        student_code=f"{1200 + sample_index}",
        selected_answers=selected_answers,
        question_states=question_states,
    )


def render_sheet(
    *,
    template: SheetTemplate,
    sheet: SyntheticSheet,
    scale: float,
    rng: random.Random,
    include_marks: bool,
) -> np.ndarray:
    width = int(BASE_PAGE_WIDTH * scale)
    height = int(BASE_PAGE_HEIGHT * scale)
    image = np.full((height, width, 3), 255, dtype=np.uint8)

    draw_reference_marks(image=image, scale=scale)
    draw_header(image=image, template=template, sheet=sheet, scale=scale)
    draw_answer_grid(
        image=image,
        template=template,
        sheet=sheet,
        scale=scale,
        rng=rng,
        include_marks=include_marks,
    )
    return image


def draw_reference_marks(*, image: np.ndarray, scale: float) -> None:
    mark_size = int(round(REFERENCE_MARK_SIZE * scale))
    offset = int(round(REFERENCE_MARK_OFFSET * scale))
    height, width = image.shape[:2]
    corners = [
        (offset, offset),
        (width - offset - mark_size, offset),
        (offset, height - offset - mark_size),
        (width - offset - mark_size, height - offset - mark_size),
    ]
    for x, y in corners:
        cv2.rectangle(image, (x, y), (x + mark_size, y + mark_size), (16, 16, 16), thickness=-1)


def draw_header(
    *,
    image: np.ndarray,
    template: SheetTemplate,
    sheet: SyntheticSheet,
    scale: float,
) -> None:
    content_width = BASE_PAGE_WIDTH - PAGE_MARGIN * 2
    header_top = BASE_PAGE_HEIGHT - 52.0
    first_row_y = header_top - 56.0
    second_row_y = first_row_y - 34.0 - 8.0
    left_width = content_width * 0.66
    right_width = content_width - left_width - 10.0

    draw_text(image, "Examen 1er periodo", PAGE_MARGIN + 14.0, pdf_to_top(header_top), 15, scale, 0.18, bold=True)
    draw_text(image, "Hoja de respuestas", PAGE_MARGIN + 14.0, pdf_to_top(header_top - 15.0), 9.5, scale, 0.38)
    draw_text(image, "1/1", BASE_PAGE_WIDTH - PAGE_MARGIN - 16.0, pdf_to_top(header_top + 1.0), 9, scale, 0.34)

    draw_field_box(
        image=image,
        x=PAGE_MARGIN,
        y=pdf_rect_top(first_row_y, 34.0),
        width=left_width,
        height=34.0,
        label="STUDENT",
        value=sheet.student_name,
        scale=scale,
    )
    draw_field_box(
        image=image,
        x=PAGE_MARGIN + left_width + 10.0,
        y=pdf_rect_top(first_row_y, 34.0),
        width=right_width,
        height=34.0,
        label="CODIGO ESTUDIANTE",
        value=sheet.student_code,
        scale=scale,
    )
    draw_barcode_field(
        image=image,
        x=PAGE_MARGIN,
        y=pdf_rect_top(second_row_y, SHEET_BARCODE_FIELD_HEIGHT),
        width=content_width,
        height=SHEET_BARCODE_FIELD_HEIGHT,
        label="CODIGO DE HOJA",
        barcode_value=sheet.sheet_id,
        scale=scale,
    )
    draw_text(
        image,
        f"Marca una opcion por pregunta. {template.total_questions} preguntas y {template.options_count} opciones.",
        PAGE_MARGIN + 2.0,
        pdf_to_top(second_row_y - 18.0),
        8.5,
        scale,
        0.3,
    )


def draw_field_box(
    *,
    image: np.ndarray,
    x: float,
    y: float,
    width: float,
    height: float,
    label: str,
    value: str,
    scale: float,
) -> None:
    draw_rect_outline(image, x, y, width, height, scale, color=0.2, thickness=1)
    draw_text(image, label, x + 8.0, y + height - 12.0, 7, scale, 0.58)
    draw_text(image, value, x + 8.0, y + 11.0, 10, scale, 0.18, bold=True)


def draw_barcode_field(
    *,
    image: np.ndarray,
    x: float,
    y: float,
    width: float,
    height: float,
    label: str,
    barcode_value: str,
    scale: float,
) -> None:
    draw_rect_outline(image, x, y, width, height, scale, color=0.2, thickness=1)
    draw_text(image, label, x + 8.0, y + height - 12.0, 7, scale, 0.58)
    draw_code39_barcode(
        image=image,
        x=x + 8.0,
        y=y + 8.0,
        width=width - 16.0,
        height=height - 20.0,
        value=barcode_value,
        scale=scale,
    )


def draw_answer_grid(
    *,
    image: np.ndarray,
    template: SheetTemplate,
    sheet: SyntheticSheet,
    scale: float,
    rng: random.Random,
    include_marks: bool,
) -> None:
    column_count = 2 if template.total_questions == 20 else 3
    questions_per_column = math.ceil(template.total_questions / column_count)
    column_gap = 14.0
    usable_width = BASE_PAGE_WIDTH - PAGE_MARGIN * 2
    column_width = (usable_width - column_gap * (column_count - 1)) / column_count
    header_top = BASE_PAGE_HEIGHT - 52.0
    first_row_y = header_top - 56.0
    second_row_y = first_row_y - 34.0 - 8.0
    grid_top = second_row_y - 28.0
    grid_bottom = 50.0
    grid_top_from_top = pdf_to_top(grid_top)
    grid_bottom_from_top = pdf_to_top(grid_bottom)
    column_header_height = 24.0
    row_height = max(
        20.0,
        math.floor((grid_top - grid_bottom - column_header_height) / questions_per_column),
    )

    for column_index in range(column_count):
        start_question = column_index * questions_per_column + 1
        end_question = min(template.total_questions, start_question + questions_per_column - 1)
        if start_question > template.total_questions:
            continue

        column_x = PAGE_MARGIN + column_index * (column_width + column_gap)
        question_label_width = 26.0
        bubble_start_x = column_x + question_label_width + 18.0
        bubble_gap = min(28.0, (column_width - question_label_width - 28.0) / template.options_count)

        draw_rect_outline(
            image,
            column_x,
            grid_top_from_top,
            column_width,
            grid_bottom_from_top - grid_top_from_top,
            scale,
            color=0.82,
            thickness=1,
        )
        draw_text(image, "Q", column_x + 8.0, pdf_to_top(grid_top - 15.0), 8, scale, 0.15, bold=True)

        for option_index, option in enumerate(option_labels(template.options_count)):
            bubble_center_x = bubble_start_x + option_index * bubble_gap
            draw_text(image, option, bubble_center_x - 2.5, pdf_to_top(grid_top - 15.0), 8, scale, 0.15, bold=True)

        draw_line(
            image,
            column_x,
            pdf_to_top(grid_top - column_header_height),
            column_x + column_width,
            pdf_to_top(grid_top - column_header_height),
            scale,
            color=0.78,
            thickness=1,
        )

        for question_number in range(start_question, end_question + 1):
            row_index = question_number - start_question
            row_top = grid_top - column_header_height - row_index * row_height
            row_top_from_top = pdf_to_top(row_top)
            row_center_y = pdf_to_top(row_top - row_height / 2)

            if row_index > 0:
                draw_line(
                    image,
                    column_x,
                    row_top_from_top,
                    column_x + column_width,
                    row_top_from_top,
                    scale,
                    color=0.88,
                    thickness=1,
                )

            draw_text(
                image,
                f"{question_number:02d}",
                column_x + 7.5,
                row_center_y + 2.8,
                8.2,
                scale,
                0.30,
            )

            for option_index, option in enumerate(option_labels(template.options_count)):
                center_x = bubble_start_x + option_index * bubble_gap
                center_y = row_center_y
                radius = min(8.0, max(6.8, row_height * 0.28))
                draw_empty_bubble(image, center_x, center_y, radius, scale)

                if include_marks and option in sheet.selected_answers.get(question_number, []):
                    draw_marked_bubble(
                        image=image,
                        center_x=center_x,
                        center_y=center_y,
                        radius=radius,
                        scale=scale,
                        rng=rng,
                    )


def draw_empty_bubble(image: np.ndarray, center_x: float, center_y: float, radius: float, scale: float) -> None:
    cv2.circle(
        image,
        to_px(center_x, center_y, scale),
        max(1, int(round(radius * scale))),
        color=(68, 68, 68),
        thickness=max(1, int(round(scale * 0.42))),
        lineType=cv2.LINE_AA,
    )


def draw_marked_bubble(
    *,
    image: np.ndarray,
    center_x: float,
    center_y: float,
    radius: float,
    scale: float,
    rng: random.Random,
) -> None:
    cx, cy = to_px(center_x, center_y, scale)
    r = max(1, int(round(radius * scale * rng.uniform(0.82, 0.98))))

    fill_color = int(rng.uniform(24, 58))
    for _ in range(rng.randint(3, 6)):
        offset_x = int(round(rng.uniform(-0.16, 0.16) * r))
        offset_y = int(round(rng.uniform(-0.16, 0.16) * r))
        axis_a = max(2, int(round(r * rng.uniform(0.75, 1.05))))
        axis_b = max(2, int(round(r * rng.uniform(0.72, 1.02))))
        angle = rng.uniform(0, 180)
        cv2.ellipse(
            image,
            (cx + offset_x, cy + offset_y),
            (axis_a, axis_b),
            angle,
            0,
            360,
            (fill_color, fill_color, fill_color),
            thickness=-1,
            lineType=cv2.LINE_AA,
        )

    for _ in range(rng.randint(1, 3)):
        line_start = (
            cx + int(round(rng.uniform(-0.75, 0.75) * r)),
            cy + int(round(rng.uniform(-0.75, 0.75) * r)),
        )
        line_end = (
            cx + int(round(rng.uniform(-0.75, 0.75) * r)),
            cy + int(round(rng.uniform(-0.75, 0.75) * r)),
        )
        cv2.line(
            image,
            line_start,
            line_end,
            (fill_color - 8, fill_color - 8, fill_color - 8),
            thickness=max(1, int(round(r * 0.22))),
            lineType=cv2.LINE_AA,
        )


def draw_code39_barcode(
    *,
    image: np.ndarray,
    x: float,
    y: float,
    width: float,
    height: float,
    value: str,
    scale: float,
) -> None:
    normalized = (value or "").strip().upper()
    if not normalized:
        return

    encoded_value = f"*{normalized}*"
    narrow_unit = resolve_code39_narrow_unit(encoded_value, width)
    wide_unit = narrow_unit * 2.2
    quiet_zone = narrow_unit * 10
    current_x = x + quiet_zone

    for character in encoded_value:
        pattern = CODE39_PATTERNS.get(character)
        if not pattern:
            continue
        for index, token in enumerate(pattern):
            run_width = wide_unit if token == "w" else narrow_unit
            if index % 2 == 0:
                x0, y0 = to_px(current_x, y, scale)
                x1, y1 = to_px(current_x + run_width, y + max(8.0, height), scale)
                cv2.rectangle(image, (x0, y0), (x1, y1), (0, 0, 0), thickness=-1)
            current_x += run_width
        current_x += narrow_unit


def resolve_code39_narrow_unit(encoded_value: str, max_width: float) -> float:
    total_units = 0.0
    for character in encoded_value:
        pattern = CODE39_PATTERNS.get(character)
        if not pattern:
            continue
        pattern_units = sum(2.2 if token == "w" else 1.0 for token in pattern)
        total_units += pattern_units + 1.0

    quiet_zone_units = 20.0
    return max(0.48, (max_width / (total_units + quiet_zone_units)) * 0.98)


def apply_augmentation(image: np.ndarray, *, rng: random.Random) -> tuple[np.ndarray, dict[str, Any]]:
    augmented = image.copy()
    height, width = augmented.shape[:2]

    brightness = rng.uniform(0.88, 1.06)
    contrast = rng.uniform(0.9, 1.08)
    augmented = np.clip((augmented.astype(np.float32) - 127.5) * contrast + 127.5, 0, 255)
    augmented = np.clip(augmented * brightness, 0, 255).astype(np.uint8)

    shadow_strength = rng.uniform(0.0, 0.18)
    if shadow_strength > 0.02:
        gradient = np.tile(np.linspace(1.0 - shadow_strength, 1.0, width, dtype=np.float32), (height, 1))
        augmented = np.clip(augmented.astype(np.float32) * gradient[:, :, None], 0, 255).astype(np.uint8)

    rotation = rng.uniform(-2.1, 2.1)
    scale_factor = rng.uniform(0.985, 1.015)
    center = (width / 2.0, height / 2.0)
    rotation_matrix = cv2.getRotationMatrix2D(center, rotation, scale_factor)
    augmented = cv2.warpAffine(
        augmented,
        rotation_matrix,
        (width, height),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )

    perspective_jitter = min(width, height) * rng.uniform(0.002, 0.008)
    src = np.float32(
        [
            [0, 0],
            [width - 1, 0],
            [width - 1, height - 1],
            [0, height - 1],
        ]
    )
    dst = np.float32(
        [
            [rng.uniform(-perspective_jitter, perspective_jitter), rng.uniform(-perspective_jitter, perspective_jitter)],
            [width - 1 + rng.uniform(-perspective_jitter, perspective_jitter), rng.uniform(-perspective_jitter, perspective_jitter)],
            [width - 1 + rng.uniform(-perspective_jitter, perspective_jitter), height - 1 + rng.uniform(-perspective_jitter, perspective_jitter)],
            [rng.uniform(-perspective_jitter, perspective_jitter), height - 1 + rng.uniform(-perspective_jitter, perspective_jitter)],
        ]
    )
    perspective_matrix = cv2.getPerspectiveTransform(src, dst)
    augmented = cv2.warpPerspective(
        augmented,
        perspective_matrix,
        (width, height),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )

    blur_kernel = rng.choice([0, 3, 5])
    if blur_kernel >= 3:
        augmented = cv2.GaussianBlur(augmented, (blur_kernel, blur_kernel), sigmaX=0)

    noise_sigma = rng.uniform(0.0, 7.5)
    if noise_sigma > 0.2:
        noise = rng_normal(shape=augmented.shape, sigma=noise_sigma, rng=rng)
        augmented = np.clip(augmented.astype(np.float32) + noise, 0, 255).astype(np.uint8)

    return augmented, {
        "brightness": round(brightness, 4),
        "contrast": round(contrast, 4),
        "shadowStrength": round(shadow_strength, 4),
        "rotation": round(rotation, 4),
        "scale": round(scale_factor, 4),
        "perspectiveJitter": round(perspective_jitter, 4),
        "blurKernel": blur_kernel,
        "noiseSigma": round(noise_sigma, 4),
    }


def rng_normal(*, shape: tuple[int, ...], sigma: float, rng: random.Random) -> np.ndarray:
    flat = [rng.gauss(0.0, sigma) for _ in range(int(np.prod(shape)))]
    return np.array(flat, dtype=np.float32).reshape(shape)


def build_template_metadata(*, template: SheetTemplate, scale: float) -> dict[str, Any]:
    return {
        "pageWidth": int(BASE_PAGE_WIDTH * scale),
        "pageHeight": int(BASE_PAGE_HEIGHT * scale),
        "scale": scale,
        "totalQuestions": template.total_questions,
        "optionsCount": template.options_count,
        "referenceCenters": {
            name: {"x": round(point[0] * scale, 4), "y": round(point[1] * scale, 4)}
            for name, point in template.reference_centers.items()
        },
        "barcodeRegion": {
            "x": round(template.barcode_region.x * scale, 4),
            "y": round(template.barcode_region.y * scale, 4),
            "width": round(template.barcode_region.width * scale, 4),
            "height": round(template.barcode_region.height * scale, 4),
        },
        "bubbles": [
            {
                "questionNumber": bubble.question_number,
                "option": bubble.option,
                "x": round(bubble.x * scale, 4),
                "y": round(bubble.y * scale, 4),
                "radius": round(bubble.radius * scale, 4),
            }
            for bubble in template.bubbles
        ],
    }


def draw_rect_outline(
    image: np.ndarray,
    x: float,
    y: float,
    width: float,
    height: float,
    scale: float,
    *,
    color: float,
    thickness: int,
) -> None:
    x0, y0 = to_px(x, y, scale)
    x1, y1 = to_px(x + width, y + height, scale)
    grayscale = int(round(255 * color))
    cv2.rectangle(image, (x0, y0), (x1, y1), (grayscale, grayscale, grayscale), thickness=thickness, lineType=cv2.LINE_AA)


def draw_line(
    image: np.ndarray,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    scale: float,
    *,
    color: float,
    thickness: int,
) -> None:
    start = to_px(x0, y0, scale)
    end = to_px(x1, y1, scale)
    grayscale = int(round(255 * color))
    cv2.line(image, start, end, (grayscale, grayscale, grayscale), thickness=thickness, lineType=cv2.LINE_AA)


def draw_text(
    image: np.ndarray,
    value: str,
    x: float,
    y: float,
    size: float,
    scale: float,
    darkness: float,
    *,
    bold: bool = False,
) -> None:
    font = cv2.FONT_HERSHEY_SIMPLEX
    font_scale = max(0.25, size * scale / 46.0)
    thickness = 2 if bold else 1
    px = to_px(x, y, scale)
    grayscale = int(round(255 * darkness))
    cv2.putText(
        image,
        value,
        px,
        font,
        font_scale,
        (grayscale, grayscale, grayscale),
        thickness=thickness,
        lineType=cv2.LINE_AA,
    )


def to_px(x: float, y: float, scale: float) -> tuple[int, int]:
    return (int(round(x * scale)), int(round(y * scale)))


def pdf_to_top(y: float) -> float:
    return BASE_PAGE_HEIGHT - y


def pdf_rect_top(y: float, height: float) -> float:
    return BASE_PAGE_HEIGHT - y - height


def write_json(path: Path, data: dict[str, Any]) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


def relative_posix(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()

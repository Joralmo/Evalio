from __future__ import annotations

from dataclasses import dataclass
import json
import math
from pathlib import Path
import random
from typing import Any, Callable, Optional

import cv2
import numpy as np

from ..schemas import ExamSessionConfigEntry, build_exam_sheet_barcode_value
from .code39 import CODE39_PATTERNS
from .template import (
    BASE_PAGE_HEIGHT,
    BASE_PAGE_WIDTH,
    PAGE_MARGIN,
    REFERENCE_MARK_OFFSET,
    REFERENCE_MARK_SIZE,
    SHEET_BARCODE_FIELD_HEIGHT,
    SIMULACRO_BAND_GAP,
    SIMULACRO_BUBBLE_RADIUS,
    SIMULACRO_NUMBER_ROW_HEIGHT,
    SIMULACRO_OPTION_LABEL_WIDTH,
    SIMULACRO_OPTION_ROW_HEIGHT,
    SIMULACRO_SECTION_GAP,
    SIMULACRO_SECTION_PADDING_X,
    SIMULACRO_SECTION_PADDING_Y,
    SIMULACRO_SECTION_TITLE_GAP,
    SIMULACRO_SECTION_TITLE_HEIGHT,
    SIMULACRO_SESSION_GAP,
    SIMULACRO_SESSION_PADDING_X,
    SIMULACRO_SESSION_PADDING_Y,
    SIMULACRO_SESSION_TITLE_GAP,
    SIMULACRO_SESSION_TITLE_HEIGHT,
    SIMULACRO_VERTICAL_BAND_GAP,
    SIMULACRO_VERTICAL_BUBBLE_RADIUS,
    SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT,
    SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH,
    SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT,
    SIMULACRO_VERTICAL_RUN_GAP,
    SIMULACRO_VERTICAL_SESSION_GAP,
    SIMULACRO_VERTICAL_SESSION_PADDING_X,
    SIMULACRO_VERTICAL_SESSION_PADDING_Y,
    SIMULACRO_VERTICAL_SESSION_TITLE_GAP,
    SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT,
    SheetTemplate,
    build_template,
    build_simulacro_layout_plan,
    build_simulacro_vertical_layout_plan,
    option_labels,
    resolve_simulacro_vertical_available_height,
    resolve_simulacro_vertical_content_width,
    resolve_simulacro_vertical_grid_top,
)


DEFAULT_SCALE = 4.0


@dataclass(frozen=True)
class AugmentationConfig:
    profile: str
    shadow_probability: float
    shadow_strength_max: float
    glare_probability: float
    glare_intensity_max: float
    smudge_probability: float
    smudge_count_max: int
    mark_artifact_probability: float
    mark_artifact_count_max: int
    optical_distortion_probability: float
    barrel_distortion_max: float
    perspective_jitter_min: float
    perspective_jitter_max: float
    rotation_max_degrees: float
    scale_jitter: float
    blur_kernel_choices: tuple[int, ...]
    noise_sigma_max: float
    jpeg_quality_min: int
    jpeg_quality_max: int


@dataclass(frozen=True)
class SyntheticSheet:
    sample_id: str
    sheet_id: str
    barcode_value: str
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
    template_type: str = "STANDARD_V1",
    session_config: Optional[ExamSessionConfigEntry] = None,
    barcode_format: str = "code39",
    augmented_variants: int,
    blank_probability: float,
    multiple_probability: float,
    augmentation_config: Optional[AugmentationConfig] = None,
    progress_callback: Optional[Callable[[int, int, SyntheticSheet], None]] = None,
) -> dict[str, Any]:
    rng = random.Random(seed)
    output_dir.mkdir(parents=True, exist_ok=True)
    resolved_augmentation_config = augmentation_config or build_augmentation_config()
    resolved_barcode_format = normalize_barcode_format(barcode_format)

    clean_dir = output_dir / "clean"
    augmented_dir = output_dir / "augmented"
    template_dir = output_dir / "template"
    clean_dir.mkdir(exist_ok=True)
    augmented_dir.mkdir(exist_ok=True)
    template_dir.mkdir(exist_ok=True)

    template = build_template(
        total_questions,
        options_count,
        template_type=template_type,
        session_config=session_config,
    )
    blank_image = render_sheet(
        template=template,
        sheet=SyntheticSheet(
            sample_id="template_blank",
            sheet_id="TPL-SIM-BASE"
            if is_simulacro_template(template.template_type)
            else "TPL-20-BASE",
            barcode_value=build_exam_sheet_barcode_value(
                "TPL-SIM-BASE"
                if is_simulacro_template(template.template_type)
                else "TPL-20-BASE"
                ,
                template_type=template.template_type,
            ),
            student_name="Plantilla Base",
            student_code="0000",
            selected_answers={},
            question_states={},
        ),
        scale=DEFAULT_SCALE,
        rng=rng,
        include_marks=False,
        barcode_format=resolved_barcode_format,
    )
    blank_path = template_dir / "blank_template.png"
    cv2.imwrite(str(blank_path), blank_image)

    template_metadata = build_template_metadata(template=template, scale=DEFAULT_SCALE)
    write_json(template_dir / "template_metadata.json", template_metadata)

    samples: list[dict[str, Any]] = []

    for index in range(1, sample_count + 1):
        sheet = build_random_sheet(
            sample_index=index,
            template=template,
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
            barcode_format=resolved_barcode_format,
        )
        clean_filename = f"{sheet.sample_id}.png"
        clean_path = clean_dir / clean_filename
        cv2.imwrite(str(clean_path), clean_image)

        augmented_files: list[dict[str, Any]] = []
        for variant_index in range(1, augmented_variants + 1):
            augmented_image, augmentation = apply_augmentation(
                clean_image,
                rng=rng,
                template=template,
                sheet=sheet,
                scale=DEFAULT_SCALE,
                config=resolved_augmentation_config,
            )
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
                "barcodeValue": sheet.barcode_value,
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
        if progress_callback is not None:
            progress_callback(index, sample_count, sheet)

    manifest = {
        "generatorVersion": "synthetic-omr/1.1",
        "seed": seed,
        "templateType": template.template_type,
        "totalQuestions": total_questions,
        "optionsCount": options_count,
        "barcodeFormat": resolved_barcode_format,
        "sessionConfig": serialize_session_config(session_config),
        "sampleCount": sample_count,
        "augmentedVariants": augmented_variants,
        "blankProbability": blank_probability,
        "multipleProbability": multiple_probability,
        "augmentationConfig": serialize_augmentation_config(resolved_augmentation_config),
        "template": {
            "blankImage": relative_posix(blank_path, output_dir),
            "metadata": relative_posix(template_dir / "template_metadata.json", output_dir),
        },
        "trainingTargets": {
            "referenceCenters": template_metadata["referenceCenters"],
            "barcodeRegion": template_metadata["barcodeRegion"],
            "bubbleCount": len(template_metadata["bubbles"]),
        },
        "samples": samples,
    }
    write_json(output_dir / "manifest.json", manifest)
    return manifest


def build_augmentation_config(
    *,
    profile: str = "standard",
    shadow_probability: Optional[float] = None,
    shadow_strength_max: Optional[float] = None,
    glare_probability: Optional[float] = None,
    glare_intensity_max: Optional[float] = None,
    smudge_probability: Optional[float] = None,
    smudge_count_max: Optional[int] = None,
    mark_artifact_probability: Optional[float] = None,
    mark_artifact_count_max: Optional[int] = None,
    optical_distortion_probability: Optional[float] = None,
    barrel_distortion_max: Optional[float] = None,
    perspective_jitter_min: Optional[float] = None,
    perspective_jitter_max: Optional[float] = None,
    rotation_max_degrees: Optional[float] = None,
    scale_jitter: Optional[float] = None,
    noise_sigma_max: Optional[float] = None,
    jpeg_quality_min: Optional[int] = None,
    jpeg_quality_max: Optional[int] = None,
) -> AugmentationConfig:
    normalized_profile = str(profile or "standard").strip().lower()
    if normalized_profile == "extreme":
        base = AugmentationConfig(
            profile="extreme",
            shadow_probability=0.92,
            shadow_strength_max=0.34,
            glare_probability=0.72,
            glare_intensity_max=0.3,
            smudge_probability=0.88,
            smudge_count_max=7,
            mark_artifact_probability=0.82,
            mark_artifact_count_max=6,
            optical_distortion_probability=0.78,
            barrel_distortion_max=0.075,
            perspective_jitter_min=0.006,
            perspective_jitter_max=0.015,
            rotation_max_degrees=3.4,
            scale_jitter=0.028,
            blur_kernel_choices=(0, 3, 5, 7),
            noise_sigma_max=12.5,
            jpeg_quality_min=38,
            jpeg_quality_max=82,
        )
    else:
        base = AugmentationConfig(
            profile="standard",
            shadow_probability=0.64,
            shadow_strength_max=0.2,
            glare_probability=0.32,
            glare_intensity_max=0.16,
            smudge_probability=0.42,
            smudge_count_max=4,
            mark_artifact_probability=0.34,
            mark_artifact_count_max=3,
            optical_distortion_probability=0.34,
            barrel_distortion_max=0.03,
            perspective_jitter_min=0.002,
            perspective_jitter_max=0.008,
            rotation_max_degrees=2.1,
            scale_jitter=0.015,
            blur_kernel_choices=(0, 3, 5),
            noise_sigma_max=7.5,
            jpeg_quality_min=56,
            jpeg_quality_max=92,
        )

    quality_min = base.jpeg_quality_min if jpeg_quality_min is None else max(18, min(98, int(jpeg_quality_min)))
    quality_max_candidate = base.jpeg_quality_max if jpeg_quality_max is None else max(quality_min, min(100, int(jpeg_quality_max)))
    return AugmentationConfig(
        profile=base.profile,
        shadow_probability=clamp_probability(shadow_probability, base.shadow_probability),
        shadow_strength_max=clamp_non_negative(shadow_strength_max, base.shadow_strength_max),
        glare_probability=clamp_probability(glare_probability, base.glare_probability),
        glare_intensity_max=clamp_non_negative(glare_intensity_max, base.glare_intensity_max),
        smudge_probability=clamp_probability(smudge_probability, base.smudge_probability),
        smudge_count_max=max(0, int(base.smudge_count_max if smudge_count_max is None else smudge_count_max)),
        mark_artifact_probability=clamp_probability(mark_artifact_probability, base.mark_artifact_probability),
        mark_artifact_count_max=max(
            0,
            int(base.mark_artifact_count_max if mark_artifact_count_max is None else mark_artifact_count_max),
        ),
        optical_distortion_probability=clamp_probability(
            optical_distortion_probability,
            base.optical_distortion_probability,
        ),
        barrel_distortion_max=clamp_non_negative(barrel_distortion_max, base.barrel_distortion_max),
        perspective_jitter_min=clamp_non_negative(perspective_jitter_min, base.perspective_jitter_min),
        perspective_jitter_max=max(
            clamp_non_negative(perspective_jitter_min, base.perspective_jitter_min),
            clamp_non_negative(perspective_jitter_max, base.perspective_jitter_max),
        ),
        rotation_max_degrees=clamp_non_negative(rotation_max_degrees, base.rotation_max_degrees),
        scale_jitter=clamp_non_negative(scale_jitter, base.scale_jitter),
        blur_kernel_choices=base.blur_kernel_choices,
        noise_sigma_max=clamp_non_negative(noise_sigma_max, base.noise_sigma_max),
        jpeg_quality_min=quality_min,
        jpeg_quality_max=quality_max_candidate,
    )


def serialize_augmentation_config(config: AugmentationConfig) -> dict[str, Any]:
    return {
        "profile": config.profile,
        "shadowProbability": round(config.shadow_probability, 4),
        "shadowStrengthMax": round(config.shadow_strength_max, 4),
        "glareProbability": round(config.glare_probability, 4),
        "glareIntensityMax": round(config.glare_intensity_max, 4),
        "smudgeProbability": round(config.smudge_probability, 4),
        "smudgeCountMax": config.smudge_count_max,
        "markArtifactProbability": round(config.mark_artifact_probability, 4),
        "markArtifactCountMax": config.mark_artifact_count_max,
        "opticalDistortionProbability": round(config.optical_distortion_probability, 4),
        "barrelDistortionMax": round(config.barrel_distortion_max, 4),
        "perspectiveJitterMin": round(config.perspective_jitter_min, 4),
        "perspectiveJitterMax": round(config.perspective_jitter_max, 4),
        "rotationMaxDegrees": round(config.rotation_max_degrees, 4),
        "scaleJitter": round(config.scale_jitter, 4),
        "blurKernelChoices": list(config.blur_kernel_choices),
        "noiseSigmaMax": round(config.noise_sigma_max, 4),
        "jpegQualityMin": config.jpeg_quality_min,
        "jpegQualityMax": config.jpeg_quality_max,
    }


def build_random_sheet(
    *,
    sample_index: int,
    template: SheetTemplate,
    blank_probability: float,
    multiple_probability: float,
    rng: random.Random,
) -> SyntheticSheet:
    question_option_map = build_question_option_map(template)
    selected_answers: dict[int, list[str]] = {}
    question_states: dict[int, str] = {}

    for question_number in range(1, template.total_questions + 1):
        labels = question_option_map.get(question_number, option_labels(template.options_count))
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

    sheet_id = (
        f"SIM-SHEET-{sample_index:04d}"
        if is_simulacro_template(template.template_type)
        else f"STD-SHEET-{sample_index:04d}"
    )

    return SyntheticSheet(
        sample_id=f"sample_{sample_index:04d}",
        sheet_id=sheet_id,
        barcode_value=build_exam_sheet_barcode_value(
            sheet_id,
            template_type=template.template_type,
        ),
        student_name=f"Student {sample_index:04d}",
        student_code=f"{1200 + sample_index}",
        selected_answers=selected_answers,
        question_states=question_states,
    )


def serialize_session_config(
    session_config: Optional[ExamSessionConfigEntry],
) -> Optional[dict[str, Any]]:
    if session_config is None:
        return None

    return {
        "version": session_config.version,
        "totalQuestions": session_config.total_questions,
        "maxOptionsCount": session_config.max_options_count,
        "sessions": [
            {
                "sessionNumber": session.session_number,
                "name": session.name,
                "questionCount": session.question_count,
                "questionStart": session.question_start,
                "questionEnd": session.question_end,
                "displayQuestionStart": session.display_question_start,
                "displayQuestionEnd": session.display_question_end,
                "sections": [
                    {
                        "sectionCode": section.section_code,
                        "subjectCode": section.subject_code,
                        "name": section.name,
                        "questionCount": section.question_count,
                        "questionStart": section.question_start,
                        "questionEnd": section.question_end,
                        "displayQuestionStart": section.display_question_start,
                        "displayQuestionEnd": section.display_question_end,
                        "optionLabels": list(section.option_labels),
                        "optionsCount": section.options_count,
                    }
                    for section in session.sections
                ],
            }
            for session in session_config.sessions
        ],
    }


def render_sheet(
    *,
    template: SheetTemplate,
    sheet: SyntheticSheet,
    scale: float,
    rng: random.Random,
    include_marks: bool,
    barcode_format: str = "code39",
) -> np.ndarray:
    width = int(BASE_PAGE_WIDTH * scale)
    height = int(BASE_PAGE_HEIGHT * scale)
    image = np.full((height, width, 3), 255, dtype=np.uint8)

    draw_reference_marks(image=image, scale=scale)
    draw_header(
        image=image,
        template=template,
        sheet=sheet,
        scale=scale,
        barcode_format=barcode_format,
    )
    if template.template_type == "SIMULACRO_ICFES_V2_VERTICAL":
        draw_simulacro_vertical_answer_grid(
            image=image,
            template=template,
            sheet=sheet,
            scale=scale,
            rng=rng,
            include_marks=include_marks,
        )
    elif template.template_type == "SIMULACRO_ICFES_V1":
        draw_simulacro_answer_grid(
            image=image,
            template=template,
            sheet=sheet,
            scale=scale,
            rng=rng,
            include_marks=include_marks,
        )
    else:
        draw_answer_grid(
            image=image,
            template=template,
            sheet=sheet,
            scale=scale,
            rng=rng,
            include_marks=include_marks,
        )
    return image


def render_blank_answer_layer(*, template: SheetTemplate, scale: float) -> np.ndarray:
    width = int(BASE_PAGE_WIDTH * scale)
    height = int(BASE_PAGE_HEIGHT * scale)
    image = np.full((height, width, 3), 255, dtype=np.uint8)
    blank_sheet = SyntheticSheet(
        sample_id="blank_grid",
        sheet_id="blank_grid",
        barcode_value=build_exam_sheet_barcode_value(
            "blank_grid",
            template_type=template.template_type,
        ),
        student_name="",
        student_code="",
        selected_answers={},
        question_states={},
    )

    if template.template_type == "SIMULACRO_ICFES_V2_VERTICAL":
        draw_simulacro_vertical_answer_grid(
            image=image,
            template=template,
            sheet=blank_sheet,
            scale=scale,
            rng=random.Random(0),
            include_marks=False,
        )
    elif template.template_type == "SIMULACRO_ICFES_V1":
        draw_simulacro_answer_grid(
            image=image,
            template=template,
            sheet=blank_sheet,
            scale=scale,
            rng=random.Random(0),
            include_marks=False,
        )
    else:
        draw_answer_grid(
            image=image,
            template=template,
            sheet=blank_sheet,
            scale=scale,
            rng=random.Random(0),
            include_marks=False,
        )

    return cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)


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
    barcode_format: str = "code39",
) -> None:
    content_width = BASE_PAGE_WIDTH - PAGE_MARGIN * 2
    header_top = BASE_PAGE_HEIGHT - 52.0
    first_row_y = header_top - 56.0
    second_row_y = first_row_y - 34.0 - 8.0
    left_width = content_width * 0.66
    right_width = content_width - left_width - 10.0

    if is_simulacro_template(template.template_type):
        title = "Simulacro ICFES Demo"
        subtitle = "Hoja de respuestas del simulacro"
        helper_text = (
            "Marca una opcion por pregunta."
            if template.template_type == "SIMULACRO_ICFES_V2_VERTICAL"
            else "Marca una opcion por pregunta. Las respuestas estan organizadas por sesion y materia."
        )
    else:
        title = "Examen 1er periodo"
        subtitle = "Hoja de respuestas"
        helper_text = (
            f"Marca una opcion por pregunta. {template.total_questions} preguntas y {template.options_count} opciones."
        )

    draw_text(image, title, PAGE_MARGIN + 14.0, pdf_to_top(header_top), 15, scale, 0.18, bold=True)
    draw_text(image, subtitle, PAGE_MARGIN + 14.0, pdf_to_top(header_top - 15.0), 9.5, scale, 0.38)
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
        barcode_value=sheet.barcode_value,
        scale=scale,
        barcode_format=barcode_format,
    )
    draw_text(
        image,
        helper_text,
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
    barcode_format: str = "code39",
) -> None:
    draw_rect_outline(image, x, y, width, height, scale, color=0.2, thickness=1)
    draw_text(image, label, x + 8.0, y + height - 12.0, 7, scale, 0.58)
    normalized_barcode_format = normalize_barcode_format(barcode_format)
    if normalized_barcode_format == "qr":
        draw_qr_barcode(
            image=image,
            x=x + 8.0,
            y=y + 4.0,
            width=width - 16.0,
            height=height - 12.0,
            value=barcode_value,
            scale=scale,
        )
        return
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


def draw_simulacro_answer_grid(
    *,
    image: np.ndarray,
    template: SheetTemplate,
    sheet: SyntheticSheet,
    scale: float,
    rng: random.Random,
    include_marks: bool,
) -> None:
    if template.session_config is None:
        return

    content_width = BASE_PAGE_WIDTH - PAGE_MARGIN * 2
    available_height = (BASE_PAGE_HEIGHT - 52.0 - 56.0 - 34.0 - 8.0 - 28.0) - 50.0
    grid_top = BASE_PAGE_HEIGHT - 52.0 - 56.0 - 34.0 - 8.0 - 28.0
    layout_plan = build_simulacro_layout_plan(
        session_config=template.session_config,
        available_width=content_width,
        available_height=available_height,
    )

    session_top = grid_top
    for session_index, session_layout in enumerate(layout_plan.sessions):
        draw_rect_outline(
            image,
            PAGE_MARGIN,
            pdf_rect_top(session_top, session_layout.natural_height * layout_plan.scale),
            content_width,
            session_layout.natural_height * layout_plan.scale,
            scale,
            color=0.16,
            thickness=1,
        )
        draw_text_centered(
            image,
            session_layout.session.name,
            PAGE_MARGIN + content_width / 2,
            pdf_to_top(
                session_top
                - SIMULACRO_SESSION_PADDING_Y * layout_plan.scale
                - SIMULACRO_SESSION_TITLE_HEIGHT * layout_plan.scale
                + 5 * layout_plan.scale
            ),
            12.2 * layout_plan.scale,
            scale,
            0.16,
            bold=True,
        )

        section_top = (
            session_top
            - SIMULACRO_SESSION_PADDING_Y * layout_plan.scale
            - SIMULACRO_SESSION_TITLE_HEIGHT * layout_plan.scale
            - SIMULACRO_SESSION_TITLE_GAP * layout_plan.scale
        )
        for section_layout in session_layout.sections:
            section_x = PAGE_MARGIN + SIMULACRO_SESSION_PADDING_X * layout_plan.scale
            section_width = content_width - SIMULACRO_SESSION_PADDING_X * 2 * layout_plan.scale
            section_height = section_layout.natural_height * layout_plan.scale
            draw_rect_outline(
                image,
                section_x,
                pdf_rect_top(section_top, section_height),
                section_width,
                section_height,
                scale,
                color=0.84,
                thickness=1,
            )

            inner_x = section_x + SIMULACRO_SECTION_PADDING_X * layout_plan.scale
            inner_width = section_width - SIMULACRO_SECTION_PADDING_X * 2 * layout_plan.scale
            section_title_y = pdf_to_top(
                section_top
                - SIMULACRO_SECTION_PADDING_Y * layout_plan.scale
                - SIMULACRO_SECTION_TITLE_HEIGHT * layout_plan.scale
                + 3.5 * layout_plan.scale
            )
            draw_text(
                image,
                section_layout.section.name,
                inner_x,
                section_title_y,
                9.2 * layout_plan.scale,
                scale,
                0.14,
                bold=True,
            )
            draw_text(
                image,
                f"Preguntas {section_layout.section.display_question_start}-{section_layout.section.display_question_end} | Opciones {', '.join(section_layout.section.option_labels)}",
                inner_x + inner_width * 0.34,
                section_title_y,
                6.1 * layout_plan.scale,
                scale,
                0.42,
            )

            band_top = (
                section_top
                - SIMULACRO_SECTION_PADDING_Y * layout_plan.scale
                - SIMULACRO_SECTION_TITLE_HEIGHT * layout_plan.scale
                - SIMULACRO_SECTION_TITLE_GAP * layout_plan.scale
            )
            option_label_center_x = inner_x + (SIMULACRO_OPTION_LABEL_WIDTH * layout_plan.scale) / 2
            question_start_x = inner_x + SIMULACRO_OPTION_LABEL_WIDTH * layout_plan.scale
            question_cell_width = section_layout.question_cell_width * layout_plan.scale

            for band_index, band in enumerate(section_layout.bands):
                for question_offset in range(band.question_count):
                    question_number = band.question_start + question_offset
                    display_number = band.display_question_start + question_offset
                    center_x = (
                        question_start_x
                        + question_offset * question_cell_width
                        + question_cell_width / 2
                    )
                    draw_text_centered(
                        image,
                        str(display_number),
                        center_x,
                        pdf_to_top(band_top - 6.5 * layout_plan.scale),
                        4.1 * layout_plan.scale if display_number >= 100 else 4.8 * layout_plan.scale,
                        scale,
                        0.16,
                        bold=True,
                    )

                    for option_index, option in enumerate(section_layout.section.option_labels):
                        center_y = (
                            band_top
                            - SIMULACRO_NUMBER_ROW_HEIGHT * layout_plan.scale
                            - (option_index + 0.5)
                            * SIMULACRO_OPTION_ROW_HEIGHT
                            * layout_plan.scale
                        )

                        if question_offset == 0:
                            draw_text_centered(
                                image,
                                option,
                                option_label_center_x,
                                pdf_to_top(center_y - 1.2 * layout_plan.scale),
                                4.8 * layout_plan.scale,
                                scale,
                                0.3,
                                bold=True,
                            )

                        draw_empty_bubble(
                            image,
                            center_x,
                            pdf_to_top(center_y),
                            max(1.2, SIMULACRO_BUBBLE_RADIUS * layout_plan.scale),
                            scale,
                        )

                        if include_marks and option in sheet.selected_answers.get(question_number, []):
                            draw_marked_bubble(
                                image=image,
                                center_x=center_x,
                                center_y=pdf_to_top(center_y),
                                radius=max(1.2, SIMULACRO_BUBBLE_RADIUS * layout_plan.scale),
                                scale=scale,
                                rng=rng,
                            )

                band_bottom = band_top - section_layout.band_height * layout_plan.scale
                if band_index < len(section_layout.bands) - 1:
                    draw_line(
                        image,
                        inner_x,
                        pdf_to_top(band_bottom - 2.5 * layout_plan.scale),
                        section_x + section_width - SIMULACRO_SECTION_PADDING_X * layout_plan.scale,
                        pdf_to_top(band_bottom - 2.5 * layout_plan.scale),
                        scale,
                        color=0.9,
                        thickness=1,
                    )
                band_top = band_bottom - SIMULACRO_BAND_GAP * layout_plan.scale

            section_top -= section_layout.natural_height * layout_plan.scale
            section_top -= SIMULACRO_SECTION_GAP * layout_plan.scale

        session_top -= session_layout.natural_height * layout_plan.scale
        if session_index < len(layout_plan.sessions) - 1:
            session_top -= SIMULACRO_SESSION_GAP * layout_plan.scale


def draw_simulacro_vertical_answer_grid(
    *,
    image: np.ndarray,
    template: SheetTemplate,
    sheet: SyntheticSheet,
    scale: float,
    rng: random.Random,
    include_marks: bool,
) -> None:
    if template.session_config is None:
        return

    layout_plan = build_simulacro_vertical_layout_plan(
        session_config=template.session_config,
        available_width=resolve_simulacro_vertical_content_width(),
        available_height=resolve_simulacro_vertical_available_height(),
    )
    grid_top = resolve_simulacro_vertical_grid_top()

    session_top = grid_top
    for session_index, session_layout in enumerate(layout_plan.sessions):
        session_height = session_layout.natural_height * layout_plan.scale
        draw_rect_outline(
            image,
            PAGE_MARGIN,
            pdf_rect_top(session_top, session_height),
            resolve_simulacro_vertical_content_width(),
            session_height,
            scale,
            color=0.14,
            thickness=1,
        )
        draw_text_centered(
            image,
            session_layout.session.name,
            PAGE_MARGIN + resolve_simulacro_vertical_content_width() / 2,
            pdf_to_top(
                session_top
                - SIMULACRO_VERTICAL_SESSION_PADDING_Y * layout_plan.scale
                - SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT * layout_plan.scale
                + 5 * layout_plan.scale
            ),
            12.6 * layout_plan.scale,
            scale,
            0.16,
            bold=True,
        )

        run_top = (
            session_top
            - SIMULACRO_VERTICAL_SESSION_PADDING_Y * layout_plan.scale
            - SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT * layout_plan.scale
            - SIMULACRO_VERTICAL_SESSION_TITLE_GAP * layout_plan.scale
        )
        inner_x = PAGE_MARGIN + SIMULACRO_VERTICAL_SESSION_PADDING_X * layout_plan.scale
        inner_width = (
            resolve_simulacro_vertical_content_width()
            - SIMULACRO_VERTICAL_SESSION_PADDING_X * 2 * layout_plan.scale
        )

        for run_index, run_layout in enumerate(session_layout.runs):
            question_start_x = (
                inner_x + SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH * layout_plan.scale
            )
            question_cell_width = run_layout.question_cell_width * layout_plan.scale
            option_label_center_x = inner_x + (
                SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH * layout_plan.scale
            ) / 2

            for band_index, band in enumerate(run_layout.bands):
                for question_offset in range(band.question_count):
                    question_number = band.question_start + question_offset
                    display_number = band.display_question_start + question_offset
                    center_x = (
                        question_start_x
                        + question_offset * question_cell_width
                        + question_cell_width / 2
                    )
                    draw_text_centered(
                        image,
                        str(display_number),
                        center_x,
                        pdf_to_top(run_top - 6.9 * layout_plan.scale),
                        4.2 * layout_plan.scale if display_number >= 100 else 4.9 * layout_plan.scale,
                        scale,
                        0.16,
                        bold=True,
                    )

                    for option_group in run_layout.option_groups:
                        for option_index, option in enumerate(option_group.labels):
                            center_y = (
                                run_top
                                - SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT
                                * layout_plan.scale
                                - option_group.row_offset * layout_plan.scale
                                - (option_index + 0.5)
                                * SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT
                                * layout_plan.scale
                            )

                            if question_offset == 0:
                                draw_text_centered(
                                    image,
                                    option,
                                    option_label_center_x,
                                    pdf_to_top(center_y - 1.15 * layout_plan.scale),
                                    4.9 * layout_plan.scale,
                                    scale,
                                    0.3,
                                    bold=True,
                                )

                            draw_empty_bubble(
                                image,
                                center_x,
                                pdf_to_top(center_y),
                                max(1.3, SIMULACRO_VERTICAL_BUBBLE_RADIUS * layout_plan.scale),
                                scale,
                            )

                            if include_marks and option in sheet.selected_answers.get(question_number, []):
                                draw_marked_bubble(
                                    image=image,
                                    center_x=center_x,
                                    center_y=pdf_to_top(center_y),
                                    radius=max(
                                        1.3,
                                        SIMULACRO_VERTICAL_BUBBLE_RADIUS
                                        * layout_plan.scale,
                                    ),
                                    scale=scale,
                                    rng=rng,
                                )

                band_bottom = run_top - run_layout.band_height * layout_plan.scale
                if band_index < len(run_layout.bands) - 1:
                    draw_line(
                        image,
                        inner_x,
                        pdf_to_top(band_bottom - 2.3 * layout_plan.scale),
                        inner_x + inner_width,
                        pdf_to_top(band_bottom - 2.3 * layout_plan.scale),
                        scale,
                        color=0.9,
                        thickness=1,
                    )
                    run_top = band_bottom - SIMULACRO_VERTICAL_BAND_GAP * layout_plan.scale
                else:
                    run_top = band_bottom

            if run_index < len(session_layout.runs) - 1:
                draw_line(
                    image,
                    inner_x,
                    pdf_to_top(run_top - SIMULACRO_VERTICAL_RUN_GAP * layout_plan.scale * 0.45),
                    inner_x + inner_width,
                    pdf_to_top(run_top - SIMULACRO_VERTICAL_RUN_GAP * layout_plan.scale * 0.45),
                    scale,
                    color=0.16,
                    thickness=1,
                )
                run_top -= SIMULACRO_VERTICAL_RUN_GAP * layout_plan.scale

        session_top -= session_layout.natural_height * layout_plan.scale
        if session_index < len(layout_plan.sessions) - 1:
            session_top -= SIMULACRO_VERTICAL_SESSION_GAP * layout_plan.scale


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
    mark_type = rng.choices(
        population=("fill", "cross", "slash"),
        weights=(0.7, 0.2, 0.1),
        k=1,
    )[0]

    if mark_type == "cross":
        thickness = max(1, int(round(r * rng.uniform(0.2, 0.4))))
        jitter = int(round(r * rng.uniform(0.05, 0.2)))
        cv2.line(
            image,
            (cx - r + jitter, cy - r),
            (cx + r - jitter, cy + r),
            (fill_color, fill_color, fill_color),
            thickness=thickness,
            lineType=cv2.LINE_AA,
        )
        cv2.line(
            image,
            (cx - r + jitter, cy + r),
            (cx + r - jitter, cy - r),
            (fill_color, fill_color, fill_color),
            thickness=thickness,
            lineType=cv2.LINE_AA,
        )
    elif mark_type == "slash":
        thickness = max(2, int(round(r * rng.uniform(0.3, 0.5))))
        jitter = int(round(r * rng.uniform(0.05, 0.2)))
        direction = rng.choice([-1, 1])
        cv2.line(
            image,
            (cx - r + jitter, cy - direction * r),
            (cx + r - jitter, cy + direction * r),
            (fill_color, fill_color, fill_color),
            thickness=thickness,
            lineType=cv2.LINE_AA,
        )
    else:
        # Messy fill simulating scribbles
        for _ in range(rng.randint(3, 8)):
            start_x = cx + int(round(rng.uniform(-0.8, 0.8) * r))
            start_y = cy + int(round(rng.uniform(-0.8, 0.8) * r))
            end_x = cx + int(round(rng.uniform(-0.8, 0.8) * r))
            end_y = cy + int(round(rng.uniform(-0.8, 0.8) * r))
            cv2.line(
                image,
                (start_x, start_y),
                (end_x, end_y),
                (fill_color, fill_color, fill_color),
                thickness=max(1, int(round(r * rng.uniform(0.25, 0.5)))),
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


def draw_qr_barcode(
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

    qr_image = build_qr_code_image(normalized)
    qr_height = max(12.0, min(height, width * 0.28))
    qr_width = qr_height
    x_offset = x + ((width - qr_width) / 2.0)
    y_offset = y + max(0.0, (height - qr_height) / 2.0)
    x0, y0 = to_px(x_offset, y_offset, scale)
    x1, y1 = to_px(x_offset + qr_width, y_offset + qr_height, scale)
    target_width = max(8, x1 - x0)
    target_height = max(8, y1 - y0)
    resized = cv2.resize(
        qr_image,
        (target_width, target_height),
        interpolation=cv2.INTER_NEAREST,
    )
    qr_bgr = cv2.cvtColor(resized, cv2.COLOR_GRAY2BGR)
    image[y0:y0 + target_height, x0:x0 + target_width] = qr_bgr


def build_qr_code_image(value: str) -> np.ndarray:
    params = cv2.QRCodeEncoder_Params()
    params.version = 0
    params.correction_level = cv2.QRCodeEncoder_CORRECT_LEVEL_M
    params.mode = cv2.QRCodeEncoder_MODE_AUTO
    params.structure_number = 1
    encoder = cv2.QRCodeEncoder_create(params)
    qr_image = encoder.encode(value)
    qr_image = np.where(qr_image > 0, 255, 0).astype(np.uint8)
    return cv2.copyMakeBorder(
        qr_image,
        2,
        2,
        2,
        2,
        cv2.BORDER_CONSTANT,
        value=255,
    )


def normalize_barcode_format(value: str | None) -> str:
    normalized = str(value or "code39").strip().lower()
    if normalized == "qr":
        return "qr"
    return "code39"


def apply_augmentation(
    image: np.ndarray,
    *,
    rng: random.Random,
    template: Optional[SheetTemplate] = None,
    sheet: Optional[SyntheticSheet] = None,
    scale: float = DEFAULT_SCALE,
    config: Optional[AugmentationConfig] = None,
) -> tuple[np.ndarray, dict[str, Any]]:
    augmented = image.copy()
    height, width = augmented.shape[:2]
    resolved_config = config or build_augmentation_config()
    applied_effects: list[str] = []

    brightness = rng.uniform(0.84, 1.08)
    contrast = rng.uniform(0.88, 1.12)
    augmented = np.clip((augmented.astype(np.float32) - 127.5) * contrast + 127.5, 0, 255)
    augmented = np.clip(augmented * brightness, 0, 255).astype(np.uint8)

    mark_artifacts = apply_mark_artifacts(
        augmented,
        template=template,
        sheet=sheet,
        scale=scale,
        rng=rng,
        config=resolved_config,
    )
    if mark_artifacts["enabled"]:
        applied_effects.append("markArtifacts")

    smudges = apply_surface_smudges(
        augmented,
        rng=rng,
        config=resolved_config,
    )
    if smudges["enabled"]:
        applied_effects.append("smudges")

    shadow = apply_asymmetric_shadow(
        augmented,
        rng=rng,
        config=resolved_config,
    )
    if shadow["enabled"]:
        applied_effects.append("shadow")

    glare = apply_specular_glare(
        augmented,
        rng=rng,
        config=resolved_config,
    )
    if glare["enabled"]:
        applied_effects.append("glare")

    rotation = rng.uniform(-resolved_config.rotation_max_degrees, resolved_config.rotation_max_degrees)
    scale_factor = rng.uniform(1.0 - resolved_config.scale_jitter, 1.0 + resolved_config.scale_jitter)
    center = (width / 2.0, height / 2.0)
    rotation_matrix = cv2.getRotationMatrix2D(center, rotation, scale_factor)
    augmented = cv2.warpAffine(
        augmented,
        rotation_matrix,
        (width, height),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )

    perspective_jitter = min(width, height) * rng.uniform(
        resolved_config.perspective_jitter_min,
        resolved_config.perspective_jitter_max,
    )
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

    optical_distortion = apply_optical_distortion(
        augmented,
        rng=rng,
        config=resolved_config,
    )
    if optical_distortion["enabled"]:
        applied_effects.append("opticalDistortion")

    blur_kernel = rng.choice(resolved_config.blur_kernel_choices)
    if blur_kernel >= 3:
        augmented = cv2.GaussianBlur(augmented, (blur_kernel, blur_kernel), sigmaX=0)
        applied_effects.append("blur")

    noise_sigma = rng.uniform(0.0, resolved_config.noise_sigma_max)
    if noise_sigma > 0.2:
        noise = rng_normal(shape=augmented.shape, sigma=noise_sigma, rng=rng)
        augmented = np.clip(augmented.astype(np.float32) + noise, 0, 255).astype(np.uint8)
        applied_effects.append("noise")

    jpeg_quality = rng.randint(resolved_config.jpeg_quality_min, resolved_config.jpeg_quality_max)
    if jpeg_quality < 100:
        ok, encoded = cv2.imencode(
            ".jpg",
            augmented,
            [cv2.IMWRITE_JPEG_QUALITY, jpeg_quality],
        )
        if ok:
            decoded = cv2.imdecode(encoded, cv2.IMREAD_COLOR)
            if decoded is not None:
                augmented = decoded
                applied_effects.append("jpeg")

    return augmented, {
        "profile": resolved_config.profile,
        "appliedEffects": applied_effects,
        "brightness": round(brightness, 4),
        "contrast": round(contrast, 4),
        "rotation": round(rotation, 4),
        "scale": round(scale_factor, 4),
        "perspectiveJitter": round(perspective_jitter, 4),
        "blurKernel": blur_kernel,
        "noiseSigma": round(noise_sigma, 4),
        "jpegQuality": int(jpeg_quality),
        "shadow": shadow,
        "glare": glare,
        "smudges": smudges,
        "markArtifacts": mark_artifacts,
        "opticalDistortion": optical_distortion,
    }


def apply_asymmetric_shadow(
    image: np.ndarray,
    *,
    rng: random.Random,
    config: AugmentationConfig,
) -> dict[str, Any]:
    if rng.random() > config.shadow_probability or config.shadow_strength_max <= 0:
        return {"enabled": False}

    height, width = image.shape[:2]
    shadow_strength = rng.uniform(config.shadow_strength_max * 0.42, config.shadow_strength_max)
    corner = rng.choice(("top_left", "top_right", "bottom_left", "bottom_right"))
    horizontal_reach = int(round(width * rng.uniform(0.28, 0.62)))
    vertical_reach = int(round(height * rng.uniform(0.2, 0.52)))
    mask = np.zeros((height, width), dtype=np.float32)
    polygon = build_corner_shadow_polygon(
        corner=corner,
        width=width,
        height=height,
        horizontal_reach=horizontal_reach,
        vertical_reach=vertical_reach,
        rng=rng,
    )
    cv2.fillConvexPoly(mask, polygon, 1.0)
    blur_size = max(31, int(round(min(width, height) * 0.05)) | 1)
    mask = cv2.GaussianBlur(mask, (blur_size, blur_size), 0)
    shadow_multiplier = 1.0 - mask[:, :, None] * shadow_strength
    image[:] = np.clip(image.astype(np.float32) * shadow_multiplier, 0, 255).astype(np.uint8)
    return {
        "enabled": True,
        "corner": corner,
        "strength": round(shadow_strength, 4),
        "blurSize": int(blur_size),
    }


def apply_specular_glare(
    image: np.ndarray,
    *,
    rng: random.Random,
    config: AugmentationConfig,
) -> dict[str, Any]:
    if rng.random() > config.glare_probability or config.glare_intensity_max <= 0:
        return {"enabled": False}

    height, width = image.shape[:2]
    center_x = rng.uniform(width * 0.18, width * 0.82)
    center_y = rng.uniform(height * 0.08, height * 0.56)
    axis_x = rng.uniform(width * 0.12, width * 0.28)
    axis_y = rng.uniform(height * 0.035, height * 0.11)
    angle = rng.uniform(-30.0, 30.0)
    intensity = rng.uniform(config.glare_intensity_max * 0.45, config.glare_intensity_max)
    mask = np.zeros((height, width), dtype=np.float32)
    cv2.ellipse(
        mask,
        (int(round(center_x)), int(round(center_y))),
        (max(10, int(round(axis_x))), max(6, int(round(axis_y)))),
        angle,
        0,
        360,
        1.0,
        thickness=-1,
        lineType=cv2.LINE_AA,
    )
    streak_width = max(9, int(round(axis_y * rng.uniform(0.8, 1.5))))
    cv2.line(
        mask,
        (
            int(round(center_x - axis_x * 1.2)),
            int(round(center_y - math.tan(math.radians(angle)) * axis_x * 0.25)),
        ),
        (
            int(round(center_x + axis_x * 1.2)),
            int(round(center_y + math.tan(math.radians(angle)) * axis_x * 0.25)),
        ),
        0.8,
        thickness=streak_width,
        lineType=cv2.LINE_AA,
    )
    blur_size = max(25, int(round(min(width, height) * 0.035)) | 1)
    mask = cv2.GaussianBlur(mask, (blur_size, blur_size), 0)
    glare_layer = 255.0 - (255.0 - image.astype(np.float32)) * (1.0 - mask[:, :, None] * intensity)
    image[:] = np.clip(glare_layer, 0, 255).astype(np.uint8)
    return {
        "enabled": True,
        "intensity": round(intensity, 4),
        "angle": round(angle, 2),
        "center": {"x": round(center_x / max(width, 1), 4), "y": round(center_y / max(height, 1), 4)},
    }


def apply_surface_smudges(
    image: np.ndarray,
    *,
    rng: random.Random,
    config: AugmentationConfig,
) -> dict[str, Any]:
    if rng.random() > config.smudge_probability or config.smudge_count_max <= 0:
        return {"enabled": False}

    height, width = image.shape[:2]
    smudge_count = rng.randint(1, max(1, config.smudge_count_max))
    overlay = image.astype(np.float32).copy()
    dark_smudges = 0
    erase_smudges = 0
    scratches = 0

    for _ in range(smudge_count):
        mask = np.zeros((height, width), dtype=np.float32)
        center = (
            int(round(rng.uniform(0, width - 1))),
            int(round(rng.uniform(0, height - 1))),
        )
        axes = (
            max(12, int(round(rng.uniform(width * 0.03, width * 0.12)))),
            max(8, int(round(rng.uniform(height * 0.012, height * 0.04)))),
        )
        angle = rng.uniform(0.0, 180.0)
        cv2.ellipse(mask, center, axes, angle, 0, 360, 1.0, thickness=-1, lineType=cv2.LINE_AA)
        blur_size = max(19, int(round(min(width, height) * 0.02)) | 1)
        mask = cv2.GaussianBlur(mask, (blur_size, blur_size), 0)
        if rng.random() < 0.45:
            erase_smudges += 1
            opacity = rng.uniform(0.03, 0.09)
            overlay = overlay * (1.0 - mask[:, :, None] * opacity) + 255.0 * mask[:, :, None] * opacity
        else:
            dark_smudges += 1
            opacity = rng.uniform(0.05, 0.14)
            target = rng.uniform(118.0, 188.0)
            overlay = overlay * (1.0 - mask[:, :, None] * opacity) + target * mask[:, :, None] * opacity

    scratch_count = rng.randint(0, max(1, config.smudge_count_max // 2))
    for _ in range(scratch_count):
        scratches += 1
        start = (
            int(round(rng.uniform(width * 0.1, width * 0.9))),
            int(round(rng.uniform(height * 0.1, height * 0.9))),
        )
        end = (
            start[0] + int(round(rng.uniform(-width * 0.12, width * 0.12))),
            start[1] + int(round(rng.uniform(-height * 0.05, height * 0.05))),
        )
        tone = int(round(rng.uniform(90, 170)))
        cv2.line(
            overlay,
            start,
            end,
            (tone, tone, tone),
            thickness=max(1, int(round(rng.uniform(1.0, 2.8)))),
            lineType=cv2.LINE_AA,
        )

    image[:] = np.clip(overlay, 0, 255).astype(np.uint8)
    return {
        "enabled": True,
        "smudgeCount": smudge_count,
        "darkSmudges": dark_smudges,
        "eraseSmudges": erase_smudges,
        "scratchCount": scratches,
    }


def apply_mark_artifacts(
    image: np.ndarray,
    *,
    template: Optional[SheetTemplate],
    sheet: Optional[SyntheticSheet],
    scale: float,
    rng: random.Random,
    config: AugmentationConfig,
) -> dict[str, Any]:
    if (
        template is None
        or sheet is None
        or rng.random() > config.mark_artifact_probability
        or config.mark_artifact_count_max <= 0
    ):
        return {"enabled": False}

    selected_bubbles = [
        bubble
        for bubble in template.bubbles
        if bubble.option in sheet.selected_answers.get(bubble.question_number, [])
    ]
    if not selected_bubbles:
        return {"enabled": False}

    artifact_count = min(
        len(selected_bubbles),
        rng.randint(1, max(1, config.mark_artifact_count_max)),
    )
    chosen_bubbles = rng.sample(selected_bubbles, k=artifact_count)
    cross_count = 0
    off_center_count = 0
    erase_count = 0

    for bubble in chosen_bubbles:
        center_x, center_y = to_px(bubble.x, bubble.y, scale)
        radius = max(5, int(round(bubble.radius * scale)))
        style = rng.choices(
            population=("cross", "off_center", "erase"),
            weights=(0.34, 0.44, 0.22),
            k=1,
        )[0]
        if style == "cross":
            cross_count += 1
            draw_cross_artifact(image, center_x=center_x, center_y=center_y, radius=radius, rng=rng)
        elif style == "off_center":
            off_center_count += 1
            draw_off_center_artifact(image, center_x=center_x, center_y=center_y, radius=radius, rng=rng)
        else:
            erase_count += 1
            draw_erase_smudge_artifact(image, center_x=center_x, center_y=center_y, radius=radius, rng=rng)

    return {
        "enabled": True,
        "artifactCount": artifact_count,
        "crossCount": cross_count,
        "offCenterCount": off_center_count,
        "eraseCount": erase_count,
    }


def apply_optical_distortion(
    image: np.ndarray,
    *,
    rng: random.Random,
    config: AugmentationConfig,
) -> dict[str, Any]:
    if rng.random() > config.optical_distortion_probability or config.barrel_distortion_max <= 0:
        return {"enabled": False}

    height, width = image.shape[:2]
    coefficient = rng.uniform(config.barrel_distortion_max * 0.35, config.barrel_distortion_max)
    cx = (width - 1) / 2.0
    cy = (height - 1) / 2.0
    yy, xx = np.indices((height, width), dtype=np.float32)
    nx = (xx - cx) / max(cx, 1.0)
    ny = (yy - cy) / max(cy, 1.0)
    r2 = nx * nx + ny * ny
    factor = 1.0 + coefficient * r2
    map_x = cx + nx * factor * max(cx, 1.0)
    map_y = cy + ny * factor * max(cy, 1.0)
    distorted = cv2.remap(
        image,
        map_x,
        map_y,
        interpolation=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )
    image[:] = distorted
    return {
        "enabled": True,
        "model": "barrel",
        "coefficient": round(coefficient, 5),
    }


def build_corner_shadow_polygon(
    *,
    corner: str,
    width: int,
    height: int,
    horizontal_reach: int,
    vertical_reach: int,
    rng: random.Random,
) -> np.ndarray:
    if corner == "top_left":
        points = [
            (0, 0),
            (horizontal_reach, 0),
            (int(round(horizontal_reach * rng.uniform(0.35, 0.75))), vertical_reach),
            (0, vertical_reach),
        ]
    elif corner == "top_right":
        points = [
            (width - 1, 0),
            (width - 1 - horizontal_reach, 0),
            (width - 1 - int(round(horizontal_reach * rng.uniform(0.35, 0.75))), vertical_reach),
            (width - 1, vertical_reach),
        ]
    elif corner == "bottom_left":
        points = [
            (0, height - 1),
            (horizontal_reach, height - 1),
            (int(round(horizontal_reach * rng.uniform(0.35, 0.75))), height - 1 - vertical_reach),
            (0, height - 1 - vertical_reach),
        ]
    else:
        points = [
            (width - 1, height - 1),
            (width - 1 - horizontal_reach, height - 1),
            (
                width - 1 - int(round(horizontal_reach * rng.uniform(0.35, 0.75))),
                height - 1 - vertical_reach,
            ),
            (width - 1, height - 1 - vertical_reach),
        ]

    return np.array(points, dtype=np.int32)


def draw_cross_artifact(
    image: np.ndarray,
    *,
    center_x: int,
    center_y: int,
    radius: int,
    rng: random.Random,
) -> None:
    tone = int(round(rng.uniform(18, 58)))
    thickness = max(1, int(round(radius * rng.uniform(0.18, 0.28))))
    jitter = int(round(radius * rng.uniform(0.12, 0.35)))
    cv2.line(
        image,
        (center_x - radius - jitter, center_y - radius),
        (center_x + radius, center_y + radius + jitter),
        (tone, tone, tone),
        thickness=thickness,
        lineType=cv2.LINE_AA,
    )
    cv2.line(
        image,
        (center_x - radius, center_y + radius),
        (center_x + radius + jitter, center_y - radius - jitter),
        (tone, tone, tone),
        thickness=thickness,
        lineType=cv2.LINE_AA,
    )


def draw_off_center_artifact(
    image: np.ndarray,
    *,
    center_x: int,
    center_y: int,
    radius: int,
    rng: random.Random,
) -> None:
    tone = int(round(rng.uniform(24, 70)))
    start = (
        center_x + int(round(rng.uniform(-1.3, 0.1) * radius)),
        center_y + int(round(rng.uniform(-1.15, 1.15) * radius)),
    )
    end = (
        center_x + int(round(rng.uniform(0.2, 1.45) * radius)),
        center_y + int(round(rng.uniform(-1.15, 1.15) * radius)),
    )
    cv2.line(
        image,
        start,
        end,
        (tone, tone, tone),
        thickness=max(1, int(round(radius * rng.uniform(0.14, 0.24)))),
        lineType=cv2.LINE_AA,
    )


def draw_erase_smudge_artifact(
    image: np.ndarray,
    *,
    center_x: int,
    center_y: int,
    radius: int,
    rng: random.Random,
) -> None:
    height, width = image.shape[:2]
    mask = np.zeros((height, width), dtype=np.float32)
    axes = (
        max(6, int(round(radius * rng.uniform(1.1, 1.8)))),
        max(4, int(round(radius * rng.uniform(0.45, 0.9)))),
    )
    offset_center = (
        int(round(center_x + rng.uniform(-0.7, 0.7) * radius)),
        int(round(center_y + rng.uniform(-0.6, 0.6) * radius)),
    )
    cv2.ellipse(
        mask,
        offset_center,
        axes,
        rng.uniform(0.0, 180.0),
        0,
        360,
        1.0,
        thickness=-1,
        lineType=cv2.LINE_AA,
    )
    blur_size = max(13, int(round(radius * 2.4)) | 1)
    mask = cv2.GaussianBlur(mask, (blur_size, blur_size), 0)
    opacity = rng.uniform(0.06, 0.13)
    lightened = image.astype(np.float32) * (1.0 - mask[:, :, None] * opacity) + 255.0 * mask[:, :, None] * opacity
    image[:] = np.clip(lightened, 0, 255).astype(np.uint8)


def rng_normal(*, shape: tuple[int, ...], sigma: float, rng: random.Random) -> np.ndarray:
    flat = [rng.gauss(0.0, sigma) for _ in range(int(np.prod(shape)))]
    return np.array(flat, dtype=np.float32).reshape(shape)


def clamp_probability(value: Optional[float], fallback: float) -> float:
    resolved = fallback if value is None else float(value)
    return max(0.0, min(1.0, resolved))


def clamp_non_negative(value: Optional[float], fallback: float) -> float:
    resolved = fallback if value is None else float(value)
    return max(0.0, resolved)


def build_template_metadata(*, template: SheetTemplate, scale: float) -> dict[str, Any]:
    return {
        "pageWidth": int(BASE_PAGE_WIDTH * scale),
        "pageHeight": int(BASE_PAGE_HEIGHT * scale),
        "scale": scale,
        "templateType": template.template_type,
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


def draw_text_centered(
    image: np.ndarray,
    value: str,
    center_x: float,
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
    (text_width, _), _ = cv2.getTextSize(value, font, font_scale, thickness)
    draw_text(
        image,
        value,
        center_x - (text_width / max(scale, 1e-6)) / 2,
        y,
        size,
        scale,
        darkness,
        bold=bold,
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


def build_question_option_map(template: SheetTemplate) -> dict[int, list[str]]:
    question_option_map: dict[int, list[str]] = {}

    for bubble in template.bubbles:
        option_list = question_option_map.setdefault(bubble.question_number, [])
        if bubble.option not in option_list:
            option_list.append(bubble.option)

    for option_list in question_option_map.values():
        option_list.sort()

    return question_option_map


def is_simulacro_template(template_type: str) -> bool:
    normalized = str(template_type or "").strip().upper()
    return normalized in {"SIMULACRO_ICFES_V1", "SIMULACRO_ICFES_V2_VERTICAL"}

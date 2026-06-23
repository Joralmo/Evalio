from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Optional

from ..schemas import (
    ExamSectionConfigEntry,
    ExamSessionConfigEntry,
    ExamSessionConfigSessionEntry,
)


BASE_PAGE_WIDTH = 595.0
BASE_PAGE_HEIGHT = 842.0

PAGE_MARGIN = 36.0
REFERENCE_MARK_SIZE = 12.0
REFERENCE_MARK_OFFSET = 20.0
HEADER_TOP_OFFSET = 52.0
FIELD_HEIGHT = 34.0
FIELD_GAP = 10.0
GRID_BOTTOM_MARGIN = 50.0
SHEET_BARCODE_FIELD_HEIGHT = 46.0

SIMULACRO_SESSION_GAP = 16.0
SIMULACRO_SESSION_PADDING_X = 12.0
SIMULACRO_SESSION_PADDING_Y = 10.0
SIMULACRO_SESSION_TITLE_HEIGHT = 18.0
SIMULACRO_SESSION_TITLE_GAP = 8.0
SIMULACRO_SECTION_GAP = 10.0
SIMULACRO_SECTION_PADDING_X = 10.0
SIMULACRO_SECTION_PADDING_Y = 10.0
SIMULACRO_SECTION_TITLE_HEIGHT = 12.0
SIMULACRO_SECTION_TITLE_GAP = 6.0
SIMULACRO_OPTION_LABEL_WIDTH = 12.0
SIMULACRO_BASE_QUESTION_COLUMN_WIDTH = 11.2
SIMULACRO_NUMBER_ROW_HEIGHT = 10.0
SIMULACRO_OPTION_ROW_HEIGHT = 7.1
SIMULACRO_BAND_GAP = 8.0
SIMULACRO_BAND_BOTTOM_PADDING = 8.0
SIMULACRO_BUBBLE_RADIUS = 2.45

SIMULACRO_VERTICAL_HEADER_TOP_OFFSET = 52.0
SIMULACRO_VERTICAL_FIELD_HEIGHT = 34.0
SIMULACRO_VERTICAL_GRID_BOTTOM_MARGIN = 50.0
SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH = 14.0
SIMULACRO_VERTICAL_BASE_QUESTION_COLUMN_WIDTH = 12.6
SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT = 10.2
SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT = 8.2
SIMULACRO_VERTICAL_SUPPLEMENTAL_GROUP_GAP = 6.2
SIMULACRO_VERTICAL_BAND_GAP = 10.0
SIMULACRO_VERTICAL_BAND_BOTTOM_PADDING = 8.5
SIMULACRO_VERTICAL_BUBBLE_RADIUS = 3.05
SIMULACRO_VERTICAL_SESSION_GAP = 18.0
SIMULACRO_VERTICAL_SESSION_PADDING_X = 14.0
SIMULACRO_VERTICAL_SESSION_PADDING_Y = 12.0
SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT = 20.0
SIMULACRO_VERTICAL_SESSION_TITLE_GAP = 10.0
SIMULACRO_VERTICAL_RUN_GAP = 14.0
SIMULACRO_VERTICAL_MIN_SCALE = 0.78
SIMULACRO_VERTICAL_MIN_BUBBLE_RADIUS = 2.35
SIMULACRO_VERTICAL_MIN_QUESTION_CELL_WIDTH = 10.15


@dataclass(frozen=True)
class DetectionProfile:
    candidate_offsets: tuple[float, ...]
    radius_scales: tuple[float, ...]
    inner_mask_ratio: float
    core_mask_ratio: float
    ring_inner_ratio: float
    ring_outer_ratio: float
    halo_inner_ratio: float
    halo_outer_ratio: float
    fill_threshold_floor: float
    fill_threshold_mad_multiplier: float
    ambiguity_margin_floor: float
    ambiguity_margin_mad_multiplier: float
    absolute_fill_score_floor: float
    absolute_inner_ratio_min: float
    absolute_center_darkness_min: float
    relative_score_lift_floor: float
    relative_score_lift_mad_multiplier: float
    relative_dark_lift_min: float
    relative_inner_lift_min: float
    rescued_raw_darkness_min: float
    rescued_center_darkness_min: float
    rescued_separation_floor: float
    rescued_separation_margin_multiplier: float
    second_candidate_fill_ratio: float
    second_candidate_score_floor: float
    second_candidate_center_darkness_min: float
    multiple_separation_margin_multiplier: float
    multiple_separation_floor: float
    multiple_candidate_fill_ratio: float
    multiple_candidate_score_floor: float
    ambiguous_separation_margin_multiplier: float
    ambiguous_separation_floor: float


STANDARD_DETECTION_PROFILE = DetectionProfile(
    candidate_offsets=(-0.54, -0.27, 0.0, 0.27, 0.54),
    radius_scales=(0.9, 0.96, 1.0, 1.05, 1.12),
    inner_mask_ratio=0.54,
    core_mask_ratio=0.34,
    ring_inner_ratio=0.70,
    ring_outer_ratio=1.02,
    halo_inner_ratio=1.08,
    halo_outer_ratio=1.42,
    fill_threshold_floor=0.04,
    fill_threshold_mad_multiplier=1.55,
    ambiguity_margin_floor=0.016,
    ambiguity_margin_mad_multiplier=0.82,
    absolute_fill_score_floor=0.09,
    absolute_inner_ratio_min=0.008,
    absolute_center_darkness_min=0.024,
    relative_score_lift_floor=0.028,
    relative_score_lift_mad_multiplier=0.92,
    relative_dark_lift_min=0.008,
    relative_inner_lift_min=0.008,
    rescued_raw_darkness_min=0.16,
    rescued_center_darkness_min=0.016,
    rescued_separation_floor=0.006,
    rescued_separation_margin_multiplier=0.36,
    second_candidate_fill_ratio=0.75,
    second_candidate_score_floor=0.05,
    second_candidate_center_darkness_min=0.016,
    multiple_separation_margin_multiplier=1.0,
    multiple_separation_floor=0.02,
    multiple_candidate_fill_ratio=0.9,
    multiple_candidate_score_floor=0.065,
    ambiguous_separation_margin_multiplier=1.2,
    ambiguous_separation_floor=0.026,
)

SIMULACRO_DETECTION_PROFILE = DetectionProfile(
    candidate_offsets=(-0.42, -0.21, 0.0, 0.21, 0.42),
    radius_scales=(0.93, 0.97, 1.0, 1.03, 1.08),
    inner_mask_ratio=0.50,
    core_mask_ratio=0.30,
    ring_inner_ratio=0.62,
    ring_outer_ratio=0.94,
    halo_inner_ratio=1.00,
    halo_outer_ratio=1.28,
    fill_threshold_floor=0.03,
    fill_threshold_mad_multiplier=1.35,
    ambiguity_margin_floor=0.013,
    ambiguity_margin_mad_multiplier=0.74,
    absolute_fill_score_floor=0.060,
    absolute_inner_ratio_min=0.004,
    absolute_center_darkness_min=0.012,
    relative_score_lift_floor=0.022,
    relative_score_lift_mad_multiplier=0.76,
    relative_dark_lift_min=0.006,
    relative_inner_lift_min=0.006,
    rescued_raw_darkness_min=0.09,
    rescued_center_darkness_min=0.009,
    rescued_separation_floor=0.004,
    rescued_separation_margin_multiplier=0.32,
    second_candidate_fill_ratio=0.72,
    second_candidate_score_floor=0.042,
    second_candidate_center_darkness_min=0.013,
    multiple_separation_margin_multiplier=1.0,
    multiple_separation_floor=0.018,
    multiple_candidate_fill_ratio=0.88,
    multiple_candidate_score_floor=0.055,
    ambiguous_separation_margin_multiplier=1.15,
    ambiguous_separation_floor=0.022,
)

SIMULACRO_VERTICAL_DETECTION_PROFILE = DetectionProfile(
    candidate_offsets=(-0.42, -0.21, 0.0, 0.21, 0.42),
    radius_scales=(0.90, 0.96, 1.0, 1.05, 1.12),
    inner_mask_ratio=0.50,
    core_mask_ratio=0.31,
    ring_inner_ratio=0.64,
    ring_outer_ratio=0.96,
    halo_inner_ratio=1.02,
    halo_outer_ratio=1.30,
    fill_threshold_floor=0.022,
    fill_threshold_mad_multiplier=1.16,
    ambiguity_margin_floor=0.010,
    ambiguity_margin_mad_multiplier=0.64,
    absolute_fill_score_floor=0.045,
    absolute_inner_ratio_min=0.004,
    absolute_center_darkness_min=0.010,
    relative_score_lift_floor=0.015,
    relative_score_lift_mad_multiplier=0.66,
    relative_dark_lift_min=0.004,
    relative_inner_lift_min=0.004,
    rescued_raw_darkness_min=0.08,
    rescued_center_darkness_min=0.008,
    rescued_separation_floor=0.003,
    rescued_separation_margin_multiplier=0.25,
    second_candidate_fill_ratio=0.72,
    second_candidate_score_floor=0.036,
    second_candidate_center_darkness_min=0.011,
    multiple_separation_margin_multiplier=0.94,
    multiple_separation_floor=0.015,
    multiple_candidate_fill_ratio=0.88,
    multiple_candidate_score_floor=0.048,
    ambiguous_separation_margin_multiplier=1.08,
    ambiguous_separation_floor=0.017,
)


@dataclass(frozen=True)
class BubbleRegion:
    question_number: int
    option: str
    x: float
    y: float
    radius: float
    session_number: Optional[int] = None
    section_code: Optional[str] = None
    subject_code: Optional[str] = None


@dataclass(frozen=True)
class BarcodeRegion:
    x: float
    y: float
    width: float
    height: float


@dataclass(frozen=True)
class SimulacroQuestionBandLayout:
    question_start: int
    question_end: int
    display_question_start: int
    display_question_end: int
    question_count: int


@dataclass(frozen=True)
class SimulacroSectionLayout:
    section: ExamSectionConfigEntry
    question_columns: int
    question_cell_width: float
    band_height: float
    natural_height: float
    bands: tuple[SimulacroQuestionBandLayout, ...]


@dataclass(frozen=True)
class SimulacroSessionLayout:
    session: ExamSessionConfigSessionEntry
    natural_height: float
    sections: tuple[SimulacroSectionLayout, ...]


@dataclass(frozen=True)
class SimulacroLayoutPlan:
    question_columns: int
    question_cell_width: float
    total_natural_height: float
    scale: float
    sessions: tuple[SimulacroSessionLayout, ...]


@dataclass(frozen=True)
class SimulacroVerticalOptionGroupLayout:
    labels: tuple[str, ...]
    row_offset: float


@dataclass(frozen=True)
class SimulacroVerticalBandLayout:
    question_start: int
    question_end: int
    display_question_start: int
    display_question_end: int
    question_count: int


@dataclass(frozen=True)
class SimulacroVerticalRunLayout:
    question_start: int
    question_end: int
    display_question_start: int
    display_question_end: int
    question_count: int
    option_labels: tuple[str, ...]
    question_columns: int
    question_cell_width: float
    band_height: float
    natural_height: float
    option_groups: tuple[SimulacroVerticalOptionGroupLayout, ...]
    bands: tuple[SimulacroVerticalBandLayout, ...]


@dataclass(frozen=True)
class SimulacroVerticalSessionLayout:
    session: ExamSessionConfigSessionEntry
    natural_height: float
    runs: tuple[SimulacroVerticalRunLayout, ...]


@dataclass(frozen=True)
class SimulacroVerticalLayoutPlan:
    question_columns: int
    question_cell_width: float
    total_natural_height: float
    scale: float
    fits_safely: bool
    effective_bubble_radius: float
    effective_question_cell_width: float
    sessions: tuple[SimulacroVerticalSessionLayout, ...]


@dataclass(frozen=True)
class SheetTemplate:
    template_type: str
    total_questions: int
    options_count: int
    bubbles: list[BubbleRegion]
    barcode_region: BarcodeRegion
    reference_centers: dict[str, tuple[float, float]]
    grid_bounds: tuple[float, float, float, float]
    detection_profile: DetectionProfile
    session_config: Optional[ExamSessionConfigEntry] = None


def build_template(
    total_questions: int,
    options_count: int,
    template_type: str = "STANDARD_V1",
    session_config: Optional[ExamSessionConfigEntry] = None,
) -> SheetTemplate:
    normalized_template_type = (template_type or "STANDARD_V1").strip().upper()

    if normalized_template_type == "SIMULACRO_ICFES_V1":
        return build_simulacro_template(session_config=session_config)

    if normalized_template_type == "SIMULACRO_ICFES_V2_VERTICAL":
        return build_simulacro_vertical_template(session_config=session_config)

    return build_standard_template(
        total_questions=total_questions,
        options_count=options_count,
    )


def build_standard_template(total_questions: int, options_count: int) -> SheetTemplate:
    column_count = 2 if total_questions == 20 else 3
    questions_per_column = math.ceil(total_questions / column_count)
    column_gap = 14.0
    usable_width = BASE_PAGE_WIDTH - PAGE_MARGIN * 2
    column_width = (usable_width - column_gap * (column_count - 1)) / column_count
    grid_top = resolve_grid_top()
    grid_bottom = GRID_BOTTOM_MARGIN
    column_header_height = 24.0
    row_height = max(
        20.0,
        math.floor((grid_top - grid_bottom - column_header_height) / questions_per_column),
    )

    bubbles: list[BubbleRegion] = []

    for column_index in range(column_count):
        start_question = column_index * questions_per_column + 1
        end_question = min(total_questions, start_question + questions_per_column - 1)
        if start_question > total_questions:
            continue

        column_x = PAGE_MARGIN + column_index * (column_width + column_gap)
        question_label_width = 26.0
        bubble_start_x = column_x + question_label_width + 18.0
        bubble_gap = min(
            28.0,
            (column_width - question_label_width - 28.0) / options_count,
        )

        for question_number in range(start_question, end_question + 1):
            row_index = question_number - start_question
            center_y_bottom = (
                grid_top - column_header_height - row_index * row_height - row_height / 2
            )
            center_y = BASE_PAGE_HEIGHT - center_y_bottom
            bubble_radius = min(8.0, max(6.8, row_height * 0.28))

            for option_index, option in enumerate(option_labels(options_count)):
                center_x = bubble_start_x + option_index * bubble_gap
                bubbles.append(
                    BubbleRegion(
                        question_number=question_number,
                        option=option,
                        x=center_x,
                        y=center_y,
                        radius=bubble_radius,
                    )
                )

    return SheetTemplate(
        template_type="STANDARD_V1",
        total_questions=total_questions,
        options_count=options_count,
        bubbles=bubbles,
        barcode_region=build_barcode_region(),
        reference_centers=build_reference_centers(),
        grid_bounds=compute_grid_bounds(bubbles),
        detection_profile=STANDARD_DETECTION_PROFILE,
        session_config=None,
    )


def build_simulacro_template(
    *, session_config: Optional[ExamSessionConfigEntry]
) -> SheetTemplate:
    if session_config is None or len(session_config.sessions) != 2:
        raise ValueError(
            "La plantilla SIMULACRO_ICFES_V1 necesita una sessionConfig válida con dos sesiones."
        )

    content_width = BASE_PAGE_WIDTH - PAGE_MARGIN * 2
    available_height = resolve_grid_top() - GRID_BOTTOM_MARGIN
    layout_plan = build_simulacro_layout_plan(
        session_config=session_config,
        available_width=content_width,
        available_height=available_height,
    )

    bubbles: list[BubbleRegion] = []
    session_top = resolve_grid_top()

    for session_index, session_layout in enumerate(layout_plan.sessions):
        session_x = PAGE_MARGIN
        section_top = (
            session_top
            - SIMULACRO_SESSION_PADDING_Y * layout_plan.scale
            - SIMULACRO_SESSION_TITLE_HEIGHT * layout_plan.scale
            - SIMULACRO_SESSION_TITLE_GAP * layout_plan.scale
        )

        for section_layout in session_layout.sections:
            section_x = session_x + SIMULACRO_SESSION_PADDING_X * layout_plan.scale
            section_width = content_width - SIMULACRO_SESSION_PADDING_X * 2 * layout_plan.scale
            inner_x = section_x + SIMULACRO_SECTION_PADDING_X * layout_plan.scale
            band_top = (
                section_top
                - SIMULACRO_SECTION_PADDING_Y * layout_plan.scale
                - SIMULACRO_SECTION_TITLE_HEIGHT * layout_plan.scale
                - SIMULACRO_SECTION_TITLE_GAP * layout_plan.scale
            )
            question_start_x = inner_x + SIMULACRO_OPTION_LABEL_WIDTH * layout_plan.scale
            question_cell_width = section_layout.question_cell_width * layout_plan.scale

            for band in section_layout.bands:
                for question_offset in range(band.question_count):
                    global_question_number = band.question_start + question_offset
                    bubble_center_x = (
                        question_start_x
                        + question_offset * question_cell_width
                        + question_cell_width / 2
                    )

                    for option_index, option_label in enumerate(
                        section_layout.section.option_labels
                    ):
                        bubble_center_y = (
                            band_top
                            - SIMULACRO_NUMBER_ROW_HEIGHT * layout_plan.scale
                            - (option_index + 0.5)
                            * SIMULACRO_OPTION_ROW_HEIGHT
                            * layout_plan.scale
                        )
                        bubbles.append(
                            BubbleRegion(
                                question_number=global_question_number,
                                option=option_label,
                                x=bubble_center_x,
                                y=BASE_PAGE_HEIGHT - bubble_center_y,
                                radius=SIMULACRO_BUBBLE_RADIUS * layout_plan.scale,
                                session_number=session_layout.session.session_number,
                                section_code=section_layout.section.section_code,
                                subject_code=section_layout.section.subject_code,
                            )
                        )

                band_bottom = band_top - section_layout.band_height * layout_plan.scale
                band_top = band_bottom - SIMULACRO_BAND_GAP * layout_plan.scale

            section_top -= section_layout.natural_height * layout_plan.scale
            section_top -= SIMULACRO_SECTION_GAP * layout_plan.scale

        session_top -= session_layout.natural_height * layout_plan.scale
        if session_index < len(layout_plan.sessions) - 1:
            session_top -= SIMULACRO_SESSION_GAP * layout_plan.scale

    return SheetTemplate(
        template_type="SIMULACRO_ICFES_V1",
        total_questions=session_config.total_questions,
        options_count=session_config.max_options_count,
        bubbles=bubbles,
        barcode_region=build_barcode_region(),
        reference_centers=build_reference_centers(),
        grid_bounds=compute_grid_bounds(bubbles),
        detection_profile=SIMULACRO_DETECTION_PROFILE,
        session_config=session_config,
    )


def build_simulacro_vertical_template(
    *, session_config: Optional[ExamSessionConfigEntry]
) -> SheetTemplate:
    if session_config is None or len(session_config.sessions) != 2:
        raise ValueError(
            "La plantilla SIMULACRO_ICFES_V2_VERTICAL necesita una sessionConfig válida con dos sesiones."
        )

    layout_plan = build_simulacro_vertical_layout_plan(
        session_config=session_config,
        available_width=resolve_simulacro_vertical_content_width(),
        available_height=resolve_simulacro_vertical_available_height(),
    )

    if not layout_plan.fits_safely:
        raise ValueError(
            "La plantilla SIMULACRO_ICFES_V2_VERTICAL no cabe de forma segura en una sola hoja."
        )

    question_metadata = build_simulacro_question_metadata_map(session_config)
    bubbles: list[BubbleRegion] = []
    session_top = resolve_simulacro_vertical_grid_top()

    for session_index, session_layout in enumerate(layout_plan.sessions):
        run_top = (
            session_top
            - SIMULACRO_VERTICAL_SESSION_PADDING_Y * layout_plan.scale
            - SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT * layout_plan.scale
            - SIMULACRO_VERTICAL_SESSION_TITLE_GAP * layout_plan.scale
        )
        inner_x = PAGE_MARGIN + SIMULACRO_VERTICAL_SESSION_PADDING_X * layout_plan.scale

        for run_index, run_layout in enumerate(session_layout.runs):
            question_start_x = (
                inner_x + SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH * layout_plan.scale
            )
            question_cell_width = run_layout.question_cell_width * layout_plan.scale

            for band_index, band in enumerate(run_layout.bands):
                for question_offset in range(band.question_count):
                    question_number = band.question_start + question_offset
                    metadata = question_metadata.get(question_number)
                    bubble_center_x = (
                        question_start_x
                        + question_offset * question_cell_width
                        + question_cell_width / 2
                    )

                    for option_group in run_layout.option_groups:
                        for option_index, option_label in enumerate(option_group.labels):
                            bubble_center_y = (
                                run_top
                                - SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT * layout_plan.scale
                                - option_group.row_offset * layout_plan.scale
                                - (option_index + 0.5)
                                * SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT
                                * layout_plan.scale
                            )
                            bubbles.append(
                                BubbleRegion(
                                    question_number=question_number,
                                    option=option_label,
                                    x=bubble_center_x,
                                    y=BASE_PAGE_HEIGHT - bubble_center_y,
                                    radius=SIMULACRO_VERTICAL_BUBBLE_RADIUS
                                    * layout_plan.scale,
                                    session_number=(
                                        metadata.session_number if metadata else None
                                    ),
                                    section_code=metadata.section_code if metadata else None,
                                    subject_code=metadata.subject_code if metadata else None,
                                )
                            )

                band_bottom = run_top - run_layout.band_height * layout_plan.scale
                run_top = band_bottom

                if band_index < len(run_layout.bands) - 1:
                    run_top -= SIMULACRO_VERTICAL_BAND_GAP * layout_plan.scale

            if run_index < len(session_layout.runs) - 1:
                run_top -= SIMULACRO_VERTICAL_RUN_GAP * layout_plan.scale

        session_top -= session_layout.natural_height * layout_plan.scale
        if session_index < len(layout_plan.sessions) - 1:
            session_top -= SIMULACRO_VERTICAL_SESSION_GAP * layout_plan.scale

    return SheetTemplate(
        template_type="SIMULACRO_ICFES_V2_VERTICAL",
        total_questions=session_config.total_questions,
        options_count=session_config.max_options_count,
        bubbles=bubbles,
        barcode_region=build_simulacro_vertical_barcode_region(),
        reference_centers=build_reference_centers(),
        grid_bounds=compute_grid_bounds(bubbles),
        detection_profile=SIMULACRO_VERTICAL_DETECTION_PROFILE,
        session_config=session_config,
    )


@dataclass(frozen=True)
class SimulacroQuestionMetadata:
    session_number: int
    section_code: str
    subject_code: str


def build_simulacro_layout_plan(
    *,
    session_config: ExamSessionConfigEntry,
    available_width: float,
    available_height: float,
) -> SimulacroLayoutPlan:
    question_area_width = (
        available_width
        - SIMULACRO_SESSION_PADDING_X * 2
        - SIMULACRO_SECTION_PADDING_X * 2
        - SIMULACRO_OPTION_LABEL_WIDTH
    )
    question_columns = max(
        1,
        math.floor(question_area_width / SIMULACRO_BASE_QUESTION_COLUMN_WIDTH),
    )
    question_cell_width = question_area_width / question_columns

    sessions: list[SimulacroSessionLayout] = []
    for session in session_config.sessions:
        section_layouts: list[SimulacroSectionLayout] = []
        for section in session.sections:
            band_count = math.ceil(section.question_count / question_columns)
            band_height = (
                SIMULACRO_NUMBER_ROW_HEIGHT
                + section.options_count * SIMULACRO_OPTION_ROW_HEIGHT
                + SIMULACRO_BAND_BOTTOM_PADDING
            )
            bands = tuple(
                build_simulacro_band(
                    section=section,
                    band_index=band_index,
                    question_columns=question_columns,
                )
                for band_index in range(band_count)
            )
            section_layouts.append(
                SimulacroSectionLayout(
                    section=section,
                    question_columns=question_columns,
                    question_cell_width=question_cell_width,
                    band_height=band_height,
                    natural_height=(
                        SIMULACRO_SECTION_PADDING_Y * 2
                        + SIMULACRO_SECTION_TITLE_HEIGHT
                        + SIMULACRO_SECTION_TITLE_GAP
                        + band_count * band_height
                        + max(0, band_count - 1) * SIMULACRO_BAND_GAP
                    ),
                    bands=bands,
                )
            )

        sessions.append(
            SimulacroSessionLayout(
                session=session,
                natural_height=(
                    SIMULACRO_SESSION_PADDING_Y * 2
                    + SIMULACRO_SESSION_TITLE_HEIGHT
                    + SIMULACRO_SESSION_TITLE_GAP
                    + sum(section.natural_height for section in section_layouts)
                    + max(0, len(section_layouts) - 1) * SIMULACRO_SECTION_GAP
                ),
                sections=tuple(section_layouts),
            )
        )

    total_natural_height = sum(session.natural_height for session in sessions) + max(
        0, len(sessions) - 1
    ) * SIMULACRO_SESSION_GAP
    scale = min(1.0, available_height / total_natural_height) if total_natural_height > 0 else 1.0

    return SimulacroLayoutPlan(
        question_columns=question_columns,
        question_cell_width=question_cell_width,
        total_natural_height=total_natural_height,
        scale=scale,
        sessions=tuple(sessions),
    )


def build_simulacro_vertical_layout_plan(
    *,
    session_config: ExamSessionConfigEntry,
    available_width: float,
    available_height: float,
) -> SimulacroVerticalLayoutPlan:
    question_area_width = (
        available_width
        - SIMULACRO_VERTICAL_SESSION_PADDING_X * 2
        - SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH
    )
    question_columns = max(
        1,
        math.floor(question_area_width / SIMULACRO_VERTICAL_BASE_QUESTION_COLUMN_WIDTH),
    )
    question_cell_width = question_area_width / question_columns

    sessions: list[SimulacroVerticalSessionLayout] = []
    for session in session_config.sessions:
        run_layouts: list[SimulacroVerticalRunLayout] = []
        for run in build_simulacro_vertical_runs(session):
            option_groups = tuple(build_simulacro_vertical_option_groups(run.option_labels))
            band_count = math.ceil(run.question_count / question_columns)
            band_height = resolve_simulacro_vertical_band_height(option_groups)
            bands = tuple(
                build_simulacro_vertical_band(
                    question_start=run.question_start,
                    display_question_start=run.display_question_start,
                    question_count=run.question_count,
                    band_index=band_index,
                    question_columns=question_columns,
                )
                for band_index in range(band_count)
            )
            run_layouts.append(
                SimulacroVerticalRunLayout(
                    question_start=run.question_start,
                    question_end=run.question_end,
                    display_question_start=run.display_question_start,
                    display_question_end=run.display_question_end,
                    question_count=run.question_count,
                    option_labels=run.option_labels,
                    question_columns=question_columns,
                    question_cell_width=question_cell_width,
                    band_height=band_height,
                    natural_height=(
                        band_count * band_height
                        + max(0, band_count - 1) * SIMULACRO_VERTICAL_BAND_GAP
                    ),
                    option_groups=option_groups,
                    bands=bands,
                )
            )

        sessions.append(
            SimulacroVerticalSessionLayout(
                session=session,
                natural_height=(
                    SIMULACRO_VERTICAL_SESSION_PADDING_Y * 2
                    + SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT
                    + SIMULACRO_VERTICAL_SESSION_TITLE_GAP
                    + sum(run.natural_height for run in run_layouts)
                    + max(0, len(run_layouts) - 1) * SIMULACRO_VERTICAL_RUN_GAP
                ),
                runs=tuple(run_layouts),
            )
        )

    total_natural_height = sum(session.natural_height for session in sessions) + max(
        0, len(sessions) - 1
    ) * SIMULACRO_VERTICAL_SESSION_GAP
    scale = (
        min(1.0, available_height / total_natural_height)
        if total_natural_height > 0
        else 1.0
    )
    effective_bubble_radius = SIMULACRO_VERTICAL_BUBBLE_RADIUS * scale
    effective_question_cell_width = question_cell_width * scale
    fits_safely = (
        total_natural_height * scale <= available_height + 0.01
        and scale >= SIMULACRO_VERTICAL_MIN_SCALE
        and effective_bubble_radius >= SIMULACRO_VERTICAL_MIN_BUBBLE_RADIUS
        and effective_question_cell_width >= SIMULACRO_VERTICAL_MIN_QUESTION_CELL_WIDTH
    )

    return SimulacroVerticalLayoutPlan(
        question_columns=question_columns,
        question_cell_width=question_cell_width,
        total_natural_height=total_natural_height,
        scale=scale,
        fits_safely=fits_safely,
        effective_bubble_radius=effective_bubble_radius,
        effective_question_cell_width=effective_question_cell_width,
        sessions=tuple(sessions),
    )


@dataclass(frozen=True)
class SimulacroVerticalRunInput:
    question_start: int
    question_end: int
    display_question_start: int
    display_question_end: int
    question_count: int
    option_labels: tuple[str, ...]


def build_simulacro_vertical_runs(
    session: ExamSessionConfigSessionEntry,
) -> list[SimulacroVerticalRunInput]:
    runs: list[SimulacroVerticalRunInput] = []

    for section in session.sections:
        previous = runs[-1] if runs else None
        option_labels = tuple(section.option_labels)

        if previous and can_merge_vertical_run(previous, section):
            runs[-1] = SimulacroVerticalRunInput(
                question_start=previous.question_start,
                question_end=section.question_end,
                display_question_start=previous.display_question_start,
                display_question_end=section.display_question_end,
                question_count=previous.question_count + section.question_count,
                option_labels=previous.option_labels,
            )
            continue

        runs.append(
            SimulacroVerticalRunInput(
                question_start=section.question_start,
                question_end=section.question_end,
                display_question_start=section.display_question_start,
                display_question_end=section.display_question_end,
                question_count=section.question_count,
                option_labels=option_labels,
            )
        )

    return runs


def can_merge_vertical_run(
    run: SimulacroVerticalRunInput,
    section: ExamSectionConfigEntry,
) -> bool:
    return (
        run.question_end + 1 == section.question_start
        and run.display_question_end + 1 == section.display_question_start
        and len(run.option_labels) == len(section.option_labels)
        and all(
            left == right for left, right in zip(run.option_labels, section.option_labels)
        )
    )


def build_simulacro_vertical_option_groups(
    option_labels: tuple[str, ...],
) -> list[SimulacroVerticalOptionGroupLayout]:
    if len(option_labels) <= 4:
        return [
            SimulacroVerticalOptionGroupLayout(
                labels=tuple(option_labels),
                row_offset=0.0,
            )
        ]

    return [
        SimulacroVerticalOptionGroupLayout(
            labels=tuple(option_labels[:4]),
            row_offset=0.0,
        ),
        SimulacroVerticalOptionGroupLayout(
            labels=tuple(option_labels[4:]),
            row_offset=(
                4 * SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT
                + SIMULACRO_VERTICAL_SUPPLEMENTAL_GROUP_GAP
            ),
        ),
    ]


def resolve_simulacro_vertical_band_height(
    option_groups: tuple[SimulacroVerticalOptionGroupLayout, ...],
) -> float:
    last_group = option_groups[-1]
    last_group_bottom = last_group.row_offset + len(last_group.labels) * (
        SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT
    )
    return (
        SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT
        + last_group_bottom
        + SIMULACRO_VERTICAL_BAND_BOTTOM_PADDING
    )


def build_simulacro_vertical_band(
    *,
    question_start: int,
    display_question_start: int,
    question_count: int,
    band_index: int,
    question_columns: int,
) -> SimulacroVerticalBandLayout:
    band_question_start = question_start + band_index * question_columns
    band_display_start = display_question_start + band_index * question_columns
    band_question_count = min(
        question_columns,
        question_count - band_index * question_columns,
    )
    return SimulacroVerticalBandLayout(
        question_start=band_question_start,
        question_end=band_question_start + band_question_count - 1,
        display_question_start=band_display_start,
        display_question_end=band_display_start + band_question_count - 1,
        question_count=band_question_count,
    )


def resolve_simulacro_vertical_content_width() -> float:
    return BASE_PAGE_WIDTH - PAGE_MARGIN * 2


def resolve_simulacro_vertical_grid_top() -> float:
    header_top = BASE_PAGE_HEIGHT - SIMULACRO_VERTICAL_HEADER_TOP_OFFSET
    first_row_y = header_top - 52.0
    second_row_y = first_row_y - SIMULACRO_VERTICAL_FIELD_HEIGHT - 8.0
    return second_row_y - 28.0


def resolve_simulacro_vertical_available_height() -> float:
    return resolve_simulacro_vertical_grid_top() - SIMULACRO_VERTICAL_GRID_BOTTOM_MARGIN


def build_simulacro_question_metadata_map(
    session_config: ExamSessionConfigEntry,
) -> dict[int, SimulacroQuestionMetadata]:
    metadata: dict[int, SimulacroQuestionMetadata] = {}

    for session in session_config.sessions:
        for section in session.sections:
            for question_number in range(section.question_start, section.question_end + 1):
                metadata[question_number] = SimulacroQuestionMetadata(
                    session_number=session.session_number,
                    section_code=section.section_code,
                    subject_code=section.subject_code,
                )

    return metadata


def build_simulacro_band(
    *,
    section: ExamSectionConfigEntry,
    band_index: int,
    question_columns: int,
) -> SimulacroQuestionBandLayout:
    question_start = section.question_start + band_index * question_columns
    display_question_start = section.display_question_start + band_index * question_columns
    question_count = min(
        question_columns,
        section.question_count - band_index * question_columns,
    )

    return SimulacroQuestionBandLayout(
        question_start=question_start,
        question_end=question_start + question_count - 1,
        display_question_start=display_question_start,
        display_question_end=display_question_start + question_count - 1,
        question_count=question_count,
    )


def resolve_grid_top() -> float:
    header_top = BASE_PAGE_HEIGHT - HEADER_TOP_OFFSET
    first_row_y = header_top - 56.0
    second_row_y = first_row_y - FIELD_HEIGHT - 8.0
    return second_row_y - 28.0


def build_barcode_region() -> BarcodeRegion:
    header_top = BASE_PAGE_HEIGHT - HEADER_TOP_OFFSET
    first_row_y = header_top - 56.0
    second_row_y = first_row_y - FIELD_HEIGHT - 8.0
    barcode_y_bottom = second_row_y + 8.0
    barcode_height = max(8.0, SHEET_BARCODE_FIELD_HEIGHT - 20.0)

    return BarcodeRegion(
        x=PAGE_MARGIN + 8.0,
        y=BASE_PAGE_HEIGHT - (barcode_y_bottom + barcode_height),
        width=(BASE_PAGE_WIDTH - PAGE_MARGIN * 2) - 16.0,
        height=barcode_height,
    )


def build_simulacro_vertical_barcode_region() -> BarcodeRegion:
    header_top = BASE_PAGE_HEIGHT - SIMULACRO_VERTICAL_HEADER_TOP_OFFSET
    first_row_y = header_top - 52.0
    second_row_y = first_row_y - SIMULACRO_VERTICAL_FIELD_HEIGHT - 8.0
    barcode_y_bottom = second_row_y + 8.0
    barcode_height = max(8.0, SHEET_BARCODE_FIELD_HEIGHT - 20.0)

    return BarcodeRegion(
        x=PAGE_MARGIN + 8.0,
        y=BASE_PAGE_HEIGHT - (barcode_y_bottom + barcode_height),
        width=resolve_simulacro_vertical_content_width() - 16.0,
        height=barcode_height,
    )


def build_reference_centers() -> dict[str, tuple[float, float]]:
    return {
        "top_left": (
            REFERENCE_MARK_OFFSET + REFERENCE_MARK_SIZE / 2,
            REFERENCE_MARK_OFFSET + REFERENCE_MARK_SIZE / 2,
        ),
        "top_right": (
            BASE_PAGE_WIDTH - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE / 2,
            REFERENCE_MARK_OFFSET + REFERENCE_MARK_SIZE / 2,
        ),
        "bottom_left": (
            REFERENCE_MARK_OFFSET + REFERENCE_MARK_SIZE / 2,
            BASE_PAGE_HEIGHT - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE / 2,
        ),
        "bottom_right": (
            BASE_PAGE_WIDTH - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE / 2,
            BASE_PAGE_HEIGHT - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE / 2,
        ),
    }


def compute_grid_bounds(
    bubbles: list[BubbleRegion],
) -> tuple[float, float, float, float]:
    min_x = min(bubble.x - bubble.radius * 1.6 for bubble in bubbles)
    min_y = min(bubble.y - bubble.radius * 1.6 for bubble in bubbles)
    max_x = max(bubble.x + bubble.radius * 1.6 for bubble in bubbles)
    max_y = max(bubble.y + bubble.radius * 1.6 for bubble in bubbles)
    return (min_x, min_y, max_x, max_y)


def option_labels(options_count: int) -> list[str]:
    return ["A", "B", "C", "D", "E", "F", "G", "H"][
        : max(0, min(options_count, 8))
    ]

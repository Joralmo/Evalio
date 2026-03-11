from __future__ import annotations

from dataclasses import dataclass
import math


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


@dataclass(frozen=True)
class BubbleRegion:
    question_number: int
    option: str
    x: float
    y: float
    radius: float


@dataclass(frozen=True)
class BarcodeRegion:
    x: float
    y: float
    width: float
    height: float


@dataclass(frozen=True)
class SheetTemplate:
    total_questions: int
    options_count: int
    bubbles: list[BubbleRegion]
    barcode_region: BarcodeRegion
    reference_centers: dict[str, tuple[float, float]]
    grid_bounds: tuple[float, float, float, float]


def build_template(total_questions: int, options_count: int) -> SheetTemplate:
    column_count = 2 if total_questions == 20 else 3
    questions_per_column = math.ceil(total_questions / column_count)
    column_gap = 14.0
    usable_width = BASE_PAGE_WIDTH - PAGE_MARGIN * 2
    column_width = (usable_width - column_gap * (column_count - 1)) / column_count
    header_top = BASE_PAGE_HEIGHT - HEADER_TOP_OFFSET
    first_row_y = header_top - 56.0
    second_row_y = first_row_y - FIELD_HEIGHT - 8.0
    grid_top = second_row_y - 28.0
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

    barcode_y_bottom = second_row_y + 8.0
    barcode_height = max(8.0, SHEET_BARCODE_FIELD_HEIGHT - 20.0)
    barcode_region = BarcodeRegion(
        x=PAGE_MARGIN + 8.0,
        y=BASE_PAGE_HEIGHT - (barcode_y_bottom + barcode_height),
        width=(BASE_PAGE_WIDTH - PAGE_MARGIN * 2) - 16.0,
        height=barcode_height,
    )

    reference_centers = {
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

    min_x = min(bubble.x - bubble.radius * 1.6 for bubble in bubbles)
    min_y = min(bubble.y - bubble.radius * 1.6 for bubble in bubbles)
    max_x = max(bubble.x + bubble.radius * 1.6 for bubble in bubbles)
    max_y = max(bubble.y + bubble.radius * 1.6 for bubble in bubbles)

    return SheetTemplate(
        total_questions=total_questions,
        options_count=options_count,
        bubbles=bubbles,
        barcode_region=barcode_region,
        reference_centers=reference_centers,
        grid_bounds=(min_x, min_y, max_x, max_y),
    )


def option_labels(options_count: int) -> list[str]:
    return ["A", "B", "C", "D", "E"][: max(0, min(options_count, 5))]

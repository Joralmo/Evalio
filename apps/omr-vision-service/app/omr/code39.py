from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Optional

import cv2
import numpy as np

from ..schemas import ExamSheetEntry


CODE39_PATTERNS: dict[str, str] = {
    "0": "nnnwwnwnn",
    "1": "wnnwnnnnw",
    "2": "nnwwnnnnw",
    "3": "wnwwnnnnn",
    "4": "nnnwwnnnw",
    "5": "wnnwwnnnn",
    "6": "nnwwwnnnn",
    "7": "nnnwnnwnw",
    "8": "wnnwnnwnn",
    "9": "nnwwnnwnn",
    "A": "wnnnnwnnw",
    "B": "nnwnnwnnw",
    "C": "wnwnnwnnn",
    "D": "nnnnwwnnw",
    "E": "wnnnwwnnn",
    "F": "nnwnwwnnn",
    "G": "nnnnnwwnw",
    "H": "wnnnnwwnn",
    "I": "nnwnnwwnn",
    "J": "nnnnwwwnn",
    "K": "wnnnnnnww",
    "L": "nnwnnnnww",
    "M": "wnwnnnnwn",
    "N": "nnnnwnnww",
    "O": "wnnnwnnwn",
    "P": "nnwnwnnwn",
    "Q": "nnnnnnwww",
    "R": "wnnnnnwwn",
    "S": "nnwnnnwwn",
    "T": "nnnnwnwwn",
    "U": "wwnnnnnnw",
    "V": "nwwnnnnnw",
    "W": "wwwnnnnnn",
    "X": "nwnnwnnnw",
    "Y": "wwnnwnnnn",
    "Z": "nwwnwnnnn",
    "-": "nwnnnnwnw",
    ".": "wwnnnnwnn",
    " ": "nwwnnnwnn",
    "$": "nwnwnwnnn",
    "/": "nwnwnnnwn",
    "+": "nwnnnwnwn",
    "%": "nnnwnwnwn",
    "*": "nwnnwnwnn",
}


@dataclass(frozen=True)
class BarcodeMatch:
    sheet: Optional[ExamSheetEntry]
    confidence: float
    observed_code: Optional[str]


def match_exam_sheet_from_barcode(
    roi_gray: np.ndarray,
    exam_sheets: list[ExamSheetEntry],
) -> BarcodeMatch:
    if roi_gray.size == 0 or not exam_sheets:
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    observed_signal = build_observed_barcode_signal(roi_gray)
    if observed_signal.size == 0:
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    best_sheet: Optional[ExamSheetEntry] = None
    best_score = -1.0

    for sheet in exam_sheets:
        expected_signal = render_code39_signal(sheet.id.upper(), observed_signal.size)
        if expected_signal.size != observed_signal.size:
            continue
        score = best_binary_alignment_score(observed_signal, expected_signal)
        if score > best_score:
            best_sheet = sheet
            best_score = score

    confidence = float(max(0.0, min(1.0, best_score)))
    if best_sheet is None or confidence < 0.58:
        return BarcodeMatch(sheet=None, confidence=confidence, observed_code=None)

    return BarcodeMatch(sheet=best_sheet, confidence=confidence, observed_code=best_sheet.id.upper())


def build_observed_barcode_signal(roi_gray: np.ndarray) -> np.ndarray:
    blur = cv2.GaussianBlur(roi_gray, (5, 5), 0)
    _, binary = cv2.threshold(
        blur,
        0,
        255,
        cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU,
    )
    column_dark_ratio = (binary > 0).mean(axis=0)
    signal = (column_dark_ratio > max(0.18, float(column_dark_ratio.mean()) * 0.75)).astype(
        np.uint8
    )

    if signal.size == 0:
        return signal

    kernel_width = max(3, int(signal.size * 0.004))
    kernel = np.ones(kernel_width, dtype=np.float32) / kernel_width
    smoothed = np.convolve(signal.astype(np.float32), kernel, mode="same")
    return (smoothed >= 0.45).astype(np.uint8)


def render_code39_signal(value: str, width: int) -> np.ndarray:
    normalized = (value or "").strip().upper()
    if not normalized:
        return np.zeros((width,), dtype=np.uint8)

    encoded = f"*{normalized}*"
    narrow_unit = resolve_code39_narrow_unit(encoded, width)
    wide_unit = narrow_unit * 2.2
    quiet_zone = narrow_unit * 10

    bars: list[tuple[float, float]] = []
    current_x = quiet_zone

    for character in encoded:
        pattern = CODE39_PATTERNS.get(character)
        if not pattern:
            continue

        for index, token in enumerate(pattern):
            run_width = wide_unit if token == "w" else narrow_unit
            is_bar = index % 2 == 0
            if is_bar:
                bars.append((current_x, current_x + run_width))
            current_x += run_width

        current_x += narrow_unit

    signal = np.zeros((width,), dtype=np.uint8)
    for start, end in bars:
        start_index = max(0, min(width - 1, int(math.floor(start))))
        end_index = max(start_index + 1, min(width, int(math.ceil(end))))
        signal[start_index:end_index] = 1

    return signal


def resolve_code39_narrow_unit(encoded_value: str, max_width: int) -> float:
    total_units = 0.0
    for character in encoded_value:
        pattern = CODE39_PATTERNS.get(character)
        if not pattern:
            continue

        pattern_units = 0.0
        for token in pattern:
            pattern_units += 2.2 if token == "w" else 1.0
        total_units += pattern_units + 1.0

    quiet_zone_units = 20.0
    return max(0.48, (max_width / (total_units + quiet_zone_units)) * 0.98)


def best_binary_alignment_score(observed: np.ndarray, expected: np.ndarray) -> float:
    if observed.size == 0 or expected.size == 0 or observed.size != expected.size:
        return 0.0

    max_shift = max(2, int(observed.size * 0.03))
    best_score = 0.0

    for shift in range(-max_shift, max_shift + 1):
        shifted = shift_binary_signal(expected, shift)
        score = float((shifted == observed).mean())
        if score > best_score:
            best_score = score

    return best_score


def shift_binary_signal(signal: np.ndarray, shift: int) -> np.ndarray:
    shifted = np.zeros_like(signal)
    if shift == 0:
        return signal.copy()

    if shift > 0:
        shifted[shift:] = signal[:-shift]
        return shifted

    shifted[:shift] = signal[-shift:]
    return shifted

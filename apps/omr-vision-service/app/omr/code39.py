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


@dataclass(frozen=True)
class BarcodeObservation:
    signal: np.ndarray
    source: str
    weight: float


def match_exam_sheet_from_barcode(
    roi_gray: np.ndarray,
    exam_sheets: list[ExamSheetEntry],
    *,
    template_type: str = "STANDARD_V1",
) -> BarcodeMatch:
    if roi_gray.size == 0 or not exam_sheets:
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    qr_match = match_exam_sheet_from_qr(
        roi_gray,
        exam_sheets,
        template_type=template_type,
    )
    if qr_match.sheet is not None:
        return qr_match

    observations = build_barcode_observations(roi_gray)
    if not observations:
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    score_by_sheet_id: dict[str, list[float]] = {
        sheet.id: []
        for sheet in exam_sheets
    }
    winner_weight_by_sheet_id: dict[str, float] = {
        sheet.id: 0.0
        for sheet in exam_sheets
    }
    total_observation_weight = 0.0

    for observation in observations:
        candidate_scores: list[tuple[ExamSheetEntry, float]] = []
        for sheet in exam_sheets:
            expected_signal = render_code39_signal(
                sheet.barcode_value(template_type=template_type),
                observation.signal.size,
            )
            if expected_signal.size != observation.signal.size:
                continue
            binary_score = best_binary_alignment_score(observation.signal, expected_signal)
            run_length_score = run_length_alignment_score(observation.signal, expected_signal)
            score = binary_score * 0.34 + run_length_score * 0.66
            score_by_sheet_id[sheet.id].append(score)
            candidate_scores.append((sheet, score))

        if not candidate_scores:
            continue

        candidate_scores.sort(key=lambda item: item[1], reverse=True)
        winner_sheet, winner_score = candidate_scores[0]
        if winner_score >= 0.48:
            winner_weight_by_sheet_id[winner_sheet.id] += observation.weight
        total_observation_weight += observation.weight

    if total_observation_weight <= 0:
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    ranked_candidates: list[tuple[ExamSheetEntry, float]] = []
    for sheet in exam_sheets:
        candidate_scores = score_by_sheet_id.get(sheet.id, [])
        if not candidate_scores:
            continue
        ordered_scores = sorted(candidate_scores, reverse=True)
        top_scores = ordered_scores[: min(4, len(ordered_scores))]
        mean_top_score = float(np.mean(top_scores)) if top_scores else 0.0
        best_score = float(ordered_scores[0])
        consensus_ratio = float(
            winner_weight_by_sheet_id.get(sheet.id, 0.0) / total_observation_weight
        )
        aggregate_score = (
            mean_top_score * 0.74
            + best_score * 0.16
            + consensus_ratio * 0.10
        )
        ranked_candidates.append((sheet, aggregate_score))

    if not ranked_candidates:
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    ranked_candidates.sort(key=lambda item: item[1], reverse=True)
    best_sheet, best_score = ranked_candidates[0]
    second_best_score = ranked_candidates[1][1] if len(ranked_candidates) > 1 else 0.0
    confidence = float(max(0.0, min(1.0, best_score)))
    margin = float(max(0.0, best_score - second_best_score))
    if not barcode_match_is_confident(
        confidence,
        margin,
        template_type=template_type,
    ):
        return BarcodeMatch(sheet=None, confidence=confidence, observed_code=None)

    return BarcodeMatch(
        sheet=best_sheet,
        confidence=confidence,
        observed_code=best_sheet.barcode_value(template_type=template_type),
    )


def build_observed_barcode_signals(roi_gray: np.ndarray) -> list[np.ndarray]:
    return [item.signal for item in build_barcode_observations(roi_gray)]


def build_barcode_observations(roi_gray: np.ndarray) -> list[BarcodeObservation]:
    if roi_gray.size == 0:
        return []

    views = build_barcode_views(roi_gray)
    if not views:
        return []

    observations: list[BarcodeObservation] = []
    band_specs = (
        ("band_full", 0.08, 0.92, 0.84),
        ("band_inner", 0.18, 0.82, 0.9),
        ("band_core", 0.26, 0.74, 0.96),
    )
    line_specs = (
        ("line_top", 0.26, 1.0),
        ("line_center", 0.5, 1.06),
        ("line_bottom", 0.74, 1.0),
    )

    for view_name, view, is_binary, base_weight in views:
        height = view.shape[0]
        for label, start_ratio, end_ratio, band_weight in band_specs:
            y0 = max(0, min(height - 1, int(round(height * start_ratio))))
            y1 = max(y0 + max(8, int(round(height * 0.12))), min(height, int(round(height * end_ratio))))
            signal = build_observed_barcode_signal(
                view[y0:y1, :],
                already_binary=is_binary,
            )
            if signal.size == 0:
                continue
            observations.append(
                BarcodeObservation(
                    signal=signal,
                    source=f"{view_name}:{label}",
                    weight=base_weight * band_weight,
                )
            )

        thickness = max(3, int(round(height * 0.08)))
        for label, center_ratio, line_weight in line_specs:
            center_y = max(0, min(height - 1, int(round(height * center_ratio))))
            y0 = max(0, center_y - (thickness // 2))
            y1 = min(height, y0 + thickness)
            signal = build_observed_barcode_signal(
                view[y0:y1, :],
                already_binary=is_binary,
            )
            if signal.size == 0:
                continue
            observations.append(
                BarcodeObservation(
                    signal=signal,
                    source=f"{view_name}:{label}",
                    weight=base_weight * line_weight,
                )
            )

    return observations


def build_observed_barcode_signal(
    roi_gray: np.ndarray,
    *,
    already_binary: bool = False,
) -> np.ndarray:
    if roi_gray.size == 0:
        return np.zeros((0,), dtype=np.uint8)

    if already_binary:
        binary = ensure_binary_barcode_mask(roi_gray)
    else:
        blur = cv2.GaussianBlur(roi_gray, (3, 3), 0)
        _, binary = cv2.threshold(
            blur,
            0,
            255,
            cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU,
        )
    binary = reinforce_vertical_strokes(binary)
    column_dark_ratio = (binary > 0).mean(axis=0)
    if column_dark_ratio.size == 0:
        return np.zeros((0,), dtype=np.uint8)

    dark_ratio_mean = float(column_dark_ratio.mean())
    quantile = float(np.quantile(column_dark_ratio, 0.55))
    threshold = max(0.14, dark_ratio_mean * 0.72, quantile * 0.88)
    signal = (column_dark_ratio >= threshold).astype(np.uint8)

    if signal.size == 0:
        return signal

    # Code39 can become very dense in the compact vertical template. A wide
    # horizontal smoother closes valid narrow spaces and makes different sheet
    # IDs look alike, so keep the cleanup below the narrow bar width.
    kernel_width = max(1, int(signal.size * 0.0015))
    if kernel_width <= 1:
        return signal
    kernel = np.ones(kernel_width, dtype=np.float32) / kernel_width
    smoothed = np.convolve(signal.astype(np.float32), kernel, mode="same")
    return (smoothed >= 0.43).astype(np.uint8)


def match_exam_sheet_from_qr(
    roi_gray: np.ndarray,
    exam_sheets: list[ExamSheetEntry],
    *,
    template_type: str = "STANDARD_V1",
) -> BarcodeMatch:
    normalized_template_type = str(template_type or "STANDARD_V1").strip().upper()
    if normalized_template_type != "SIMULACRO_ICFES_V2_VERTICAL":
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    expected_sheets = {
        sheet.barcode_value(template_type=template_type): sheet
        for sheet in exam_sheets
    }
    if not expected_sheets:
        return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)

    detector = cv2.QRCodeDetector()
    for _view_name, view, is_binary, _weight in build_barcode_views(roi_gray):
        for candidate_view in build_qr_candidate_views(view):
            decoded = decode_qr_payload(detector, candidate_view, is_binary=is_binary)
            if not decoded:
                continue
            sheet = expected_sheets.get(decoded)
            if sheet is None:
                continue
            return BarcodeMatch(
                sheet=sheet,
                confidence=0.99,
                observed_code=decoded,
            )

    return BarcodeMatch(sheet=None, confidence=0.0, observed_code=None)


def decode_qr_payload(
    detector: cv2.QRCodeDetector,
    image: np.ndarray,
    *,
    is_binary: bool,
) -> str | None:
    prepared = image
    if is_binary:
        prepared = np.where(image > 0, 0, 255).astype(np.uint8)
    decoded, _points, _straight = detector.detectAndDecode(prepared)
    normalized = str(decoded or "").strip().upper()
    return normalized or None


def build_qr_candidate_views(roi_gray: np.ndarray) -> list[np.ndarray]:
    if roi_gray.size == 0:
        return []

    height, width = roi_gray.shape[:2]
    candidate_views = [roi_gray]
    square_size = max(72, min(height + 24, int(round(width * 0.22))))
    square_size = min(square_size, width, max(height, 72))
    if square_size <= 0:
        return candidate_views

    for center_ratio in (0.22, 0.5, 0.78):
        center_x = int(round(width * center_ratio))
        half = square_size // 2
        x0 = max(0, min(width - square_size, center_x - half))
        x1 = min(width, x0 + square_size)
        candidate_views.append(roi_gray[:, x0:x1])

    return candidate_views


def build_barcode_views(
    roi_gray: np.ndarray,
) -> list[tuple[str, np.ndarray, bool, float]]:
    base = ensure_uint8_grayscale(roi_gray)
    if base.size == 0:
        return []
    normalized = cv2.normalize(base, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
    sharpened = sharpen_barcode_roi(normalized)
    adaptive_binary = build_vertical_adaptive_binary(sharpened)
    return [
        ("normalized", normalized, False, 0.94),
        ("sharpened", sharpened, False, 1.0),
        ("adaptive_vertical", adaptive_binary, True, 1.08),
    ]


def ensure_uint8_grayscale(image: np.ndarray) -> np.ndarray:
    if image.ndim == 3:
        image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    if image.dtype == np.uint8:
        return image
    return np.clip(image, 0, 255).astype(np.uint8)


def sharpen_barcode_roi(roi_gray: np.ndarray) -> np.ndarray:
    blur = cv2.GaussianBlur(roi_gray, (0, 0), sigmaX=1.15, sigmaY=1.15)
    return cv2.addWeighted(roi_gray, 1.85, blur, -0.85, 0)


def build_vertical_adaptive_binary(roi_gray: np.ndarray) -> np.ndarray:
    block_size = max(17, int(round(roi_gray.shape[1] * 0.08)))
    if block_size % 2 == 0:
        block_size += 1
    block_size = min(block_size, 81)
    binary = cv2.adaptiveThreshold(
        roi_gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        block_size,
        7,
    )
    return reinforce_vertical_strokes(binary)


def ensure_binary_barcode_mask(image: np.ndarray) -> np.ndarray:
    if image.dtype != np.uint8:
        image = np.clip(image, 0, 255).astype(np.uint8)
    unique_values = np.unique(image)
    if unique_values.size <= 2 and set(int(item) for item in unique_values.tolist()).issubset({0, 1, 255}):
        if unique_values.size == 1 and int(unique_values[0]) == 1:
            return (image * 255).astype(np.uint8)
        return np.where(image > 0, 255, 0).astype(np.uint8)
    _, binary = cv2.threshold(
        image,
        0,
        255,
        cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU,
    )
    return binary


def reinforce_vertical_strokes(binary: np.ndarray) -> np.ndarray:
    kernel_height = max(3, int(round(binary.shape[0] * 0.3)))
    vertical_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, kernel_height))
    refined = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, vertical_kernel)
    cleanup_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, 2))
    return cv2.morphologyEx(refined, cv2.MORPH_OPEN, cleanup_kernel)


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


def run_length_alignment_score(observed: np.ndarray, expected: np.ndarray) -> float:
    if observed.size == 0 or expected.size == 0 or observed.size != expected.size:
        return 0.0

    observed_runs = build_run_lengths(observed)
    expected_runs = build_run_lengths(expected)
    if not observed_runs or len(observed_runs) != len(expected_runs):
        return 0.0

    total_expected_width = 0.0
    total_error = 0.0

    for observed_run, expected_run in zip(observed_runs, expected_runs):
        observed_bit, observed_width = observed_run
        expected_bit, expected_width = expected_run
        if observed_bit != expected_bit:
            return 0.0
        total_expected_width += expected_width
        total_error += abs(observed_width - expected_width)

    if total_expected_width <= 0:
        return 0.0

    return float(max(0.0, 1.0 - (total_error / total_expected_width)))


def build_run_lengths(signal: np.ndarray) -> list[tuple[int, int]]:
    if signal.size == 0:
        return []

    runs: list[tuple[int, int]] = []
    current_value = int(signal[0])
    current_length = 1

    for raw_value in signal[1:]:
        value = int(raw_value)
        if value == current_value:
            current_length += 1
            continue
        runs.append((current_value, current_length))
        current_value = value
        current_length = 1

    runs.append((current_value, current_length))

    while runs and runs[0][0] == 0:
        runs = runs[1:]
    while runs and runs[-1][0] == 0:
        runs = runs[:-1]

    return runs


def barcode_match_is_confident(
    confidence: float,
    margin: float,
    *,
    template_type: str = "STANDARD_V1",
) -> bool:
    normalized_template_type = str(template_type or "STANDARD_V1").strip().upper()
    if normalized_template_type == "SIMULACRO_ICFES_V2_VERTICAL":
        if confidence >= 0.69:
            return True
        return confidence >= 0.64 and margin >= 0.02

    if confidence >= 0.72:
        return True

    return confidence >= 0.68 and margin >= 0.035


def shift_binary_signal(signal: np.ndarray, shift: int) -> np.ndarray:
    shifted = np.zeros_like(signal)
    if shift == 0:
        return signal.copy()

    if shift > 0:
        shifted[shift:] = signal[:-shift]
        return shifted

    shifted[:shift] = signal[-shift:]
    return shifted

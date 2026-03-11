from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import math
from typing import Any, Optional

import cv2
import numpy as np

from ..schemas import AnswerKeyEntry, ExamSheetEntry
from .code39 import match_exam_sheet_from_barcode
from .template import BASE_PAGE_HEIGHT, BASE_PAGE_WIDTH, BubbleRegion, SheetTemplate, build_template


CANVAS_SCALE = 4.0
CANVAS_WIDTH = int(BASE_PAGE_WIDTH * CANVAS_SCALE)
CANVAS_HEIGHT = int(BASE_PAGE_HEIGHT * CANVAS_SCALE)


@dataclass(frozen=True)
class BubbleMeasurement:
    bubble: BubbleRegion
    center_x: float
    center_y: float
    radius: float
    score: float
    core_dark_ratio: float
    inner_dark_ratio: float
    center_darkness: float
    ring_dark_ratio: float
    halo_dark_ratio: float


class OmrAnalyzer:
    processing_version = "omr-vision-service/1.0"

    def analyze(
        self,
        *,
        image_bytes: bytes,
        total_questions: int,
        options_count: int,
        answer_key: list[AnswerKeyEntry],
        exam_sheets: list[ExamSheetEntry],
    ) -> dict[str, Any]:
        original_image = decode_image(image_bytes)
        if original_image is None:
            raise ValueError("No fue posible leer la imagen enviada al servicio OMR.")

        template = build_template(total_questions, options_count)
        grayscale = cv2.cvtColor(original_image, cv2.COLOR_BGR2GRAY)
        perspective = detect_and_warp_document(grayscale, template)
        warped_gray = perspective["warped_gray"]
        warped_color = perspective["warped_color"]
        alignment_confidence = perspective["alignment_confidence"]

        barcode_match = recognize_exam_sheet(warped_gray, template, exam_sheets)
        measurements_by_question = measure_bubbles(
            warped_gray=warped_gray,
            template=template,
        )
        answer_payload = build_answers_payload(
            measurements_by_question=measurements_by_question,
            answer_key=answer_key,
            template=template,
        )

        contrast_score = compute_contrast_score(warped_gray)
        review_reasons = build_review_reasons(
            answer_payload=answer_payload,
            alignment_confidence=alignment_confidence,
            contrast_score=contrast_score,
            identity_confidence=barcode_match["identity_confidence"],
        )
        requires_manual_review = len(review_reasons) > 0
        is_reliable_for_grading = (
            answer_payload["detectedCount"] >= max(1, math.floor(total_questions * 0.8))
            and answer_payload["ambiguousCount"] + answer_payload["multipleCount"]
            <= max(1, math.floor(total_questions * 0.15))
            and alignment_confidence >= 0.6
            and contrast_score >= 0.35
        )

        return {
            "processingVersion": self.processing_version,
            "totalQuestions": total_questions,
            "processedAt": datetime.now(timezone.utc).isoformat(),
            "detectedCount": answer_payload["detectedCount"],
            "blankCount": answer_payload["blankCount"],
            "ambiguousCount": answer_payload["ambiguousCount"],
            "multipleCount": answer_payload["multipleCount"],
            "requiresManualReview": requires_manual_review,
            "isReliableForGrading": is_reliable_for_grading,
            "reviewReasons": review_reasons,
            "answers": answer_payload["answers"],
            "score": answer_payload["score"],
            "maxScore": answer_payload["maxScore"],
            "correctCount": answer_payload["correctCount"],
            "incorrectCount": answer_payload["incorrectCount"],
            "identityConfidence": barcode_match["identity_confidence"],
            "recognizedSheetCode": barcode_match["recognized_sheet_code"],
            "recognizedExamSheetId": barcode_match["recognized_exam_sheet_id"],
            "recognizedStudentCode": barcode_match["recognized_student_code"],
            "recognizedStudentName": barcode_match["recognized_student_name"],
            "overlayMarks": answer_payload["overlayMarks"],
            "failureMessage": None,
            "debug": {
                "alignmentConfidence": round(alignment_confidence, 4),
                "contrastScore": round(contrast_score, 4),
                "documentSize": {
                    "width": int(warped_color.shape[1]),
                    "height": int(warped_color.shape[0]),
                },
            },
        }


def decode_image(image_bytes: bytes) -> Optional[np.ndarray]:
    buffer = np.frombuffer(image_bytes, dtype=np.uint8)
    if buffer.size == 0:
        return None
    return cv2.imdecode(buffer, cv2.IMREAD_COLOR)


def detect_and_warp_document(grayscale: np.ndarray, template: SheetTemplate) -> dict[str, Any]:
    marker_points = detect_reference_markers(grayscale)
    src_points = np.array(
        [
            marker_points["top_left"],
            marker_points["top_right"],
            marker_points["bottom_right"],
            marker_points["bottom_left"],
        ],
        dtype=np.float32,
    )
    dst_points = np.array(
        [
            scale_point(template.reference_centers["top_left"]),
            scale_point(template.reference_centers["top_right"]),
            scale_point(template.reference_centers["bottom_right"]),
            scale_point(template.reference_centers["bottom_left"]),
        ],
        dtype=np.float32,
    )

    transform = cv2.getPerspectiveTransform(src_points, dst_points)
    warped_gray = cv2.warpPerspective(
        grayscale,
        transform,
        (CANVAS_WIDTH, CANVAS_HEIGHT),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )
    warped_color = cv2.cvtColor(warped_gray, cv2.COLOR_GRAY2BGR)

    expected = dst_points
    observed = np.array(src_points, dtype=np.float32)
    diagonal = math.hypot(float(grayscale.shape[1]), float(grayscale.shape[0]))
    reprojection_error = float(np.mean(np.linalg.norm(observed - observed.mean(axis=0), axis=1)))
    marker_spread = float(np.mean(np.linalg.norm(expected - expected.mean(axis=0), axis=1)))
    normalized_error = min(1.0, abs(reprojection_error - marker_spread) / max(diagonal, 1.0))
    alignment_confidence = max(0.0, min(1.0, 1.0 - normalized_error * 3.2))

    return {
        "warped_gray": warped_gray,
        "warped_color": warped_color,
        "alignment_confidence": alignment_confidence,
    }


def detect_reference_markers(grayscale: np.ndarray) -> dict[str, tuple[float, float]]:
    height, width = grayscale.shape[:2]
    corner_boxes = {
        "top_left": (0, 0, int(width * 0.22), int(height * 0.22)),
        "top_right": (int(width * 0.78), 0, width, int(height * 0.22)),
        "bottom_left": (0, int(height * 0.78), int(width * 0.22), height),
        "bottom_right": (int(width * 0.78), int(height * 0.78), width, height),
    }
    detected: dict[str, tuple[float, float]] = {}

    for name, (x0, y0, x1, y1) in corner_boxes.items():
        roi = grayscale[y0:y1, x0:x1]
        blur = cv2.GaussianBlur(roi, (5, 5), 0)
        _, binary = cv2.threshold(
            blur,
            0,
            255,
            cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU,
        )
        contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        best_center: Optional[tuple[float, float]] = None
        best_score = -1.0

        for contour in contours:
            area = cv2.contourArea(contour)
            if area < roi.size * 0.002:
                continue

            x, y, w, h = cv2.boundingRect(contour)
            if min(w, h) <= 0:
                continue

            aspect = w / float(h)
            if aspect < 0.68 or aspect > 1.32:
                continue

            fill_ratio = area / float(w * h)
            if fill_ratio < 0.45:
                continue

            center = (x0 + x + w / 2, y0 + y + h / 2)
            target = expected_corner_target(name, width, height)
            distance = math.dist(center, target)
            score = fill_ratio * 2.4 + min(w, h) / max(width, height) - distance / max(width, height)
            if score > best_score:
                best_score = score
                best_center = center

        if best_center is None:
            raise ValueError("No fue posible alinear la hoja con los marcadores negros.")

        detected[name] = best_center

    return detected


def expected_corner_target(name: str, width: int, height: int) -> tuple[float, float]:
    inset = min(width, height) * 0.04
    if name == "top_left":
        return (inset, inset)
    if name == "top_right":
        return (width - inset, inset)
    if name == "bottom_left":
        return (inset, height - inset)
    return (width - inset, height - inset)


def scale_point(point: tuple[float, float]) -> tuple[float, float]:
    return (point[0] * CANVAS_SCALE, point[1] * CANVAS_SCALE)


def recognize_exam_sheet(
    warped_gray: np.ndarray,
    template: SheetTemplate,
    exam_sheets: list[ExamSheetEntry],
) -> dict[str, Any]:
    barcode = template.barcode_region
    x0 = max(0, int(round(barcode.x * CANVAS_SCALE)) - 8)
    y0 = max(0, int(round(barcode.y * CANVAS_SCALE)) - 6)
    x1 = min(warped_gray.shape[1], int(round((barcode.x + barcode.width) * CANVAS_SCALE)) + 8)
    y1 = min(warped_gray.shape[0], int(round((barcode.y + barcode.height) * CANVAS_SCALE)) + 6)
    roi = warped_gray[y0:y1, x0:x1]
    barcode_match = match_exam_sheet_from_barcode(roi, exam_sheets)
    matched_sheet = barcode_match.sheet

    return {
        "identity_confidence": barcode_match.confidence,
        "recognized_sheet_code": barcode_match.observed_code,
        "recognized_exam_sheet_id": matched_sheet.id if matched_sheet else None,
        "recognized_student_code": matched_sheet.student.student_code if matched_sheet else None,
        "recognized_student_name": matched_sheet.student.full_name if matched_sheet else None,
    }


def measure_bubbles(
    *,
    warped_gray: np.ndarray,
    template: SheetTemplate,
) -> dict[int, list[BubbleMeasurement]]:
    grid_x0, grid_y0, grid_x1, grid_y1 = template.grid_bounds
    roi = warped_gray[
        max(0, int(grid_y0 * CANVAS_SCALE - 20)) : min(warped_gray.shape[0], int(grid_y1 * CANVAS_SCALE + 20)),
        max(0, int(grid_x0 * CANVAS_SCALE - 20)) : min(warped_gray.shape[1], int(grid_x1 * CANVAS_SCALE + 20)),
    ]
    circles = detect_hough_circles(roi, origin_x=max(0, int(grid_x0 * CANVAS_SCALE - 20)), origin_y=max(0, int(grid_y0 * CANVAS_SCALE - 20)))
    binary = cv2.adaptiveThreshold(
        warped_gray,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        31,
        7,
    )

    by_question: dict[int, list[BubbleMeasurement]] = {}
    for bubble in template.bubbles:
        center_x = bubble.x * CANVAS_SCALE
        center_y = bubble.y * CANVAS_SCALE
        radius = bubble.radius * CANVAS_SCALE
        matched_circle = find_nearest_circle(circles, center_x, center_y, radius * 1.15)
        if matched_circle is not None:
            center_x, center_y, radius = matched_circle

        measurement = refine_bubble_measurement(
            warped_gray=warped_gray,
            binary=binary,
            bubble=bubble,
            center_x=center_x,
            center_y=center_y,
            radius=radius,
        )
        by_question.setdefault(bubble.question_number, []).append(measurement)

    return by_question


def refine_bubble_measurement(
    *,
    warped_gray: np.ndarray,
    binary: np.ndarray,
    bubble: BubbleRegion,
    center_x: float,
    center_y: float,
    radius: float,
) -> BubbleMeasurement:
    expected_center_x = bubble.x * CANVAS_SCALE
    expected_center_y = bubble.y * CANVAS_SCALE
    expected_radius = bubble.radius * CANVAS_SCALE

    candidate_offsets = (-0.48, -0.24, 0.0, 0.24, 0.48)
    radius_scales = (0.90, 0.96, 1.0, 1.04, 1.10)
    best_measurement: Optional[BubbleMeasurement] = None
    best_adjusted_score = -999.0

    for radius_scale in radius_scales:
        candidate_radius = radius * radius_scale
        step = candidate_radius * 0.34
        for offset_y in candidate_offsets:
            for offset_x in candidate_offsets:
                candidate_center_x = center_x + offset_x * step
                candidate_center_y = center_y + offset_y * step
                measurement = evaluate_bubble(
                    warped_gray=warped_gray,
                    binary=binary,
                    bubble=bubble,
                    center_x=candidate_center_x,
                    center_y=candidate_center_y,
                    radius=candidate_radius,
                )
                expected_distance = math.dist(
                    (candidate_center_x, candidate_center_y),
                    (expected_center_x, expected_center_y),
                )
                radius_error = abs(candidate_radius - expected_radius)
                anchor_distance = math.dist(
                    (candidate_center_x, candidate_center_y),
                    (center_x, center_y),
                )
                adjusted_score = (
                    measurement.score
                    + measurement.core_dark_ratio * 0.18
                    + measurement.center_darkness * 0.08
                    - expected_distance / max(expected_radius * 11.0, 1.0)
                    - anchor_distance / max(expected_radius * 13.5, 1.0)
                    - radius_error / max(expected_radius * 10.5, 1.0)
                )
                if adjusted_score > best_adjusted_score:
                    best_adjusted_score = adjusted_score
                    best_measurement = measurement

    if best_measurement is None:
        raise ValueError("No fue posible medir una burbuja de la hoja OMR.")

    return best_measurement


def detect_hough_circles(roi: np.ndarray, *, origin_x: int, origin_y: int) -> list[tuple[float, float, float]]:
    if roi.size == 0:
        return []

    blurred = cv2.medianBlur(roi, 5)
    circles = cv2.HoughCircles(
        blurred,
        cv2.HOUGH_GRADIENT,
        dp=1.18,
        minDist=max(12, int(20 * CANVAS_SCALE / 4)),
        param1=90,
        param2=15,
        minRadius=max(8, int(5.5 * CANVAS_SCALE)),
        maxRadius=max(12, int(11.5 * CANVAS_SCALE)),
    )
    if circles is None:
        return []

    detections: list[tuple[float, float, float]] = []
    for x, y, radius in circles[0]:
        detections.append((origin_x + float(x), origin_y + float(y), float(radius)))
    return detections


def find_nearest_circle(
    circles: list[tuple[float, float, float]],
    center_x: float,
    center_y: float,
    max_distance: float,
) -> Optional[tuple[float, float, float]]:
    best_circle: Optional[tuple[float, float, float]] = None
    best_distance = max_distance
    for circle in circles:
        distance = math.dist((center_x, center_y), (circle[0], circle[1]))
        if distance <= best_distance:
            best_distance = distance
            best_circle = circle
    return best_circle


def evaluate_bubble(
    *,
    warped_gray: np.ndarray,
    binary: np.ndarray,
    bubble: BubbleRegion,
    center_x: float,
    center_y: float,
    radius: float,
) -> BubbleMeasurement:
    pad = int(radius * 1.7)
    x0 = max(0, int(round(center_x)) - pad)
    y0 = max(0, int(round(center_y)) - pad)
    x1 = min(warped_gray.shape[1], int(round(center_x)) + pad)
    y1 = min(warped_gray.shape[0], int(round(center_y)) + pad)

    patch_gray = warped_gray[y0:y1, x0:x1]
    patch_binary = binary[y0:y1, x0:x1]
    yy, xx = np.ogrid[y0:y1, x0:x1]
    distance = np.sqrt((xx - center_x) ** 2 + (yy - center_y) ** 2)

    inner_mask = distance <= radius * 0.42
    core_mask = distance <= radius * 0.30
    ring_mask = (distance >= radius * 0.68) & (distance <= radius * 1.04)
    halo_mask = (distance >= radius * 1.08) & (distance <= radius * 1.45)

    inner_dark_ratio = ratio_from_binary(patch_binary, inner_mask, x0, y0)
    core_dark_ratio = ratio_from_binary(patch_binary, core_mask, x0, y0)
    ring_dark_ratio = ratio_from_binary(patch_binary, ring_mask, x0, y0)
    halo_dark_ratio = ratio_from_binary(patch_binary, halo_mask, x0, y0)
    center_darkness = mean_darkness(patch_gray, inner_mask, x0, y0)

    score = (
        core_dark_ratio * 0.95
        + inner_dark_ratio * 0.75
        + center_darkness * 0.55
        - ring_dark_ratio * 0.28
        - halo_dark_ratio * 0.18
    )

    return BubbleMeasurement(
        bubble=bubble,
        center_x=center_x,
        center_y=center_y,
        radius=radius,
        score=float(score),
        core_dark_ratio=float(core_dark_ratio),
        inner_dark_ratio=float(inner_dark_ratio),
        center_darkness=float(center_darkness),
        ring_dark_ratio=float(ring_dark_ratio),
        halo_dark_ratio=float(halo_dark_ratio),
    )


def ratio_from_binary(
    patch_binary: np.ndarray,
    mask: np.ndarray,
    offset_x: int,
    offset_y: int,
) -> float:
    if patch_binary.size == 0:
        return 0.0
    pixels = patch_binary[mask]
    if pixels.size == 0:
        return 0.0
    return float((pixels > 0).mean())


def mean_darkness(
    patch_gray: np.ndarray,
    mask: np.ndarray,
    offset_x: int,
    offset_y: int,
) -> float:
    if patch_gray.size == 0:
        return 0.0
    pixels = patch_gray[mask]
    if pixels.size == 0:
        return 0.0
    return float((255.0 - pixels.astype(np.float32)).mean() / 255.0)


def build_answers_payload(
    *,
    measurements_by_question: dict[int, list[BubbleMeasurement]],
    answer_key: list[AnswerKeyEntry],
    template: SheetTemplate,
) -> dict[str, Any]:
    answer_key_by_question = {entry.question_number: entry for entry in answer_key}
    all_scores = np.array(
        [
            measurement.score
            for measurements in measurements_by_question.values()
            for measurement in measurements
        ],
        dtype=np.float32,
    )
    median_score = float(np.median(all_scores)) if all_scores.size else 0.0
    mad_score = float(np.median(np.abs(all_scores - median_score))) if all_scores.size else 0.0
    fill_threshold = median_score + max(0.055, mad_score * 2.15)
    ambiguity_margin = max(0.028, mad_score * 0.95)

    answers: list[dict[str, Any]] = []
    overlay_marks: list[dict[str, Any]] = []
    detected_count = 0
    blank_count = 0
    ambiguous_count = 0
    multiple_count = 0
    correct_count = 0
    incorrect_count = 0
    score = 0.0
    max_score = sum(entry.score_weight for entry in answer_key) if answer_key else float(template.total_questions)

    for question_number in range(1, template.total_questions + 1):
        measurements = sorted(
            measurements_by_question.get(question_number, []),
            key=lambda item: item.score,
            reverse=True,
        )
        best = measurements[0] if measurements else None
        second = measurements[1] if len(measurements) > 1 else None
        question_scores = np.array([item.score for item in measurements], dtype=np.float32)
        question_darkness = np.array([item.center_darkness for item in measurements], dtype=np.float32)
        question_inner = np.array([item.inner_dark_ratio for item in measurements], dtype=np.float32)
        question_score_median = float(np.median(question_scores)) if question_scores.size else median_score
        question_darkness_median = float(np.median(question_darkness)) if question_darkness.size else 0.0
        question_inner_median = float(np.median(question_inner)) if question_inner.size else 0.0

        state = "blank"
        selected_option: Optional[str] = None
        is_correct: Optional[bool] = None
        confidence = 0.0

        if best is None:
            blank_count += 1
        else:
            separation = best.score - (second.score if second else median_score)
            relative_score_lift = best.score - question_score_median
            relative_dark_lift = best.center_darkness - question_darkness_median
            relative_inner_lift = best.inner_dark_ratio - question_inner_median
            confident_fill_global = (
                best.score >= fill_threshold
                and best.inner_dark_ratio >= 0.095
                and best.core_dark_ratio >= 0.085
                and best.center_darkness >= 0.105
            )
            confident_fill_local = (
                relative_score_lift >= max(0.045, mad_score * 1.05)
                and relative_dark_lift >= 0.028
                and relative_inner_lift >= 0.032
                and best.inner_dark_ratio >= 0.082
                and best.center_darkness >= 0.092
            )
            confident_fill_isolated = (
                best.core_dark_ratio >= max(0.102, best.ring_dark_ratio + 0.02)
                and best.center_darkness >= 0.096
                and best.inner_dark_ratio >= 0.074
                and separation >= max(ambiguity_margin * 0.72, 0.022)
            )
            confident_fill = (
                confident_fill_global
                or confident_fill_local
                or confident_fill_isolated
            )
            ambiguous_fill = (
                second is not None
                and (
                    second.score >= fill_threshold * 0.93
                    or (second.score - question_score_median) >= max(0.04, mad_score * 0.95)
                )
                and separation < max(ambiguity_margin, 0.036)
            )

            if not confident_fill:
                state = "blank"
                blank_count += 1
            elif ambiguous_fill:
                state = "ambiguous"
                selected_option = best.bubble.option
                ambiguous_count += 1
            else:
                state = "filled"
                selected_option = best.bubble.option
                detected_count += 1
                confidence = min(
                    1.0,
                    max(
                        0.05,
                        (
                            max(best.score - fill_threshold + ambiguity_margin, 0.0)
                            + max(relative_score_lift, 0.0)
                            + max(relative_dark_lift, 0.0) * 0.45
                        )
                        / max(0.09, ambiguity_margin * 2.4),
                    ),
                )

        key_entry = answer_key_by_question.get(question_number)
        correct_option = key_entry.correct_option if key_entry else None

        if state == "filled" and selected_option:
            if correct_option is not None:
                is_correct = selected_option == correct_option
                if is_correct:
                    correct_count += 1
                    score += key_entry.score_weight if key_entry else 1.0
                else:
                    incorrect_count += 1
            overlay_marks.append(
                build_overlay_mark(
                    measurement=find_measurement_for_option(measurements, selected_option),
                    kind="correct" if is_correct is True else ("incorrect" if is_correct is False else "detected"),
                )
            )
            if is_correct is False and correct_option:
                correct_measurement = find_measurement_for_option(measurements, correct_option)
                if correct_measurement is not None:
                    overlay_marks.append(
                        build_overlay_mark(
                            measurement=correct_measurement,
                            kind="expected_correct",
                        )
                    )
        elif state in {"ambiguous", "multiple"} and selected_option:
            if state == "multiple":
                multiple_count += 1
            overlay_marks.append(
                build_overlay_mark(
                    measurement=find_measurement_for_option(measurements, selected_option),
                    kind="ambiguous",
                )
            )

        answers.append(
            {
                "questionNumber": question_number,
                "state": state,
                "confidence": round(confidence, 4),
                "selectedOption": selected_option,
                "isCorrect": is_correct,
            }
        )

    return {
        "answers": answers,
        "overlayMarks": [mark for mark in overlay_marks if mark is not None],
        "detectedCount": detected_count,
        "blankCount": blank_count,
        "ambiguousCount": ambiguous_count,
        "multipleCount": multiple_count,
        "correctCount": correct_count,
        "incorrectCount": incorrect_count,
        "score": round(score, 2),
        "maxScore": round(max_score, 2),
    }


def find_measurement_for_option(
    measurements: list[BubbleMeasurement],
    option: str,
) -> Optional[BubbleMeasurement]:
    for measurement in measurements:
        if measurement.bubble.option == option:
            return measurement
    return None


def build_overlay_mark(
    *,
    measurement: Optional[BubbleMeasurement],
    kind: str,
) -> Optional[dict[str, Any]]:
    if measurement is None:
        return None

    return {
        "questionNumber": measurement.bubble.question_number,
        "option": measurement.bubble.option,
        "kind": kind,
        "x": round(measurement.center_x / CANVAS_WIDTH, 6),
        "y": round(measurement.center_y / CANVAS_HEIGHT, 6),
        "radius": round(measurement.radius / CANVAS_WIDTH, 6),
    }


def compute_contrast_score(warped_gray: np.ndarray) -> float:
    std = float(np.std(warped_gray.astype(np.float32) / 255.0))
    return max(0.0, min(1.0, std / 0.24))


def build_review_reasons(
    *,
    answer_payload: dict[str, Any],
    alignment_confidence: float,
    contrast_score: float,
    identity_confidence: float,
) -> list[str]:
    reasons: list[str] = []

    if contrast_score < 0.35:
        reasons.append("La hoja quedó tenue o con poco contraste")
    if alignment_confidence < 0.6:
        reasons.append("La hoja no quedó alineada con suficiente precisión")
    if answer_payload["ambiguousCount"] > 0 or answer_payload["multipleCount"] > 0:
        reasons.append("Se detectaron respuestas dudosas que conviene revisar")
    if identity_confidence < 0.58:
        reasons.append("No se pudo identificar con seguridad la hoja del estudiante")

    return reasons

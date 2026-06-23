from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
import base64
import math
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np

from ..ml import (
    BarcodeWindowModel,
    BubbleFillModel,
    MarkerPatchModel,
    load_model_registry,
    resolve_detector_mode,
)
from ..ml.barcode_model import BarcodeLocalizationResult, build_barcode_feature_vector
from ..ml.bubble_crops import prepare_bubble_crop
from ..ml.bubble_model import BubbleClassificationResult, build_bubble_feature_vector
from ..ml.marker_model import MarkerLocalizationResult, build_marker_feature_vector
from ..schemas import AnswerKeyEntry, ExamSessionConfigEntry, ExamSheetEntry
from .code39 import match_exam_sheet_from_barcode
from .synthetic_dataset import render_blank_answer_layer
from .template import (
    BASE_PAGE_HEIGHT,
    BASE_PAGE_WIDTH,
    REFERENCE_MARK_SIZE,
    BubbleRegion,
    SheetTemplate,
    build_template,
)


CANVAS_SCALE = 4.0
CANVAS_WIDTH = int(BASE_PAGE_WIDTH * CANVAS_SCALE)
CANVAS_HEIGHT = int(BASE_PAGE_HEIGHT * CANVAS_SCALE)
MARKED_ACTIVATION_THRESHOLD = 0.6
REVIEW_ACTIVATION_THRESHOLD = 0.46
SINGLE_MARK_REVIEW_THRESHOLD = 0.56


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
    raw_inner_darkness: float


@dataclass(frozen=True)
class BubbleActivationAssessment:
    measurement: BubbleMeasurement
    mark_confidence: float
    review_confidence: float
    empty_confidence: float


class OmrAnalyzer:
    processing_version = "omr-vision-service/1.2-multi-template"

    def __init__(
        self,
        *,
        detector_mode: str = "auto",
        model_registry_path: str | None = None,
        debug_dump_enabled: bool = False,
        debug_dump_dir: str | None = None,
    ) -> None:
        self.detector_mode = detector_mode
        self.model_registry_path = model_registry_path
        self.debug_dump_enabled = debug_dump_enabled
        self.debug_dump_dir = debug_dump_dir

    def analyze(
        self,
        *,
        image_bytes: bytes,
        exam_id: str | None = None,
        total_questions: int,
        options_count: int,
        template_type: str,
        is_normalized_input: bool,
        session_config: Optional[ExamSessionConfigEntry],
        answer_key: list[AnswerKeyEntry],
        exam_sheets: list[ExamSheetEntry],
    ) -> dict[str, Any]:
        original_image = decode_image(image_bytes)
        if original_image is None:
            raise ValueError("No fue posible leer la imagen enviada al servicio OMR.")

        registry = load_model_registry(self.model_registry_path)
        detector_mode = resolve_detector_mode(self.detector_mode, registry=registry)
        template = build_template(
            total_questions,
            options_count,
            template_type=template_type,
            session_config=session_config,
        )
        grayscale = cv2.cvtColor(original_image, cv2.COLOR_BGR2GRAY)
        perspective = detect_and_warp_document(
            grayscale,
            template,
            is_normalized_input=is_normalized_input,
            detector_mode=detector_mode,
            marker_model=registry.marker_model,
        )
        warped_gray = perspective["warped_gray"]
        warped_color = perspective["warped_color"]
        alignment_confidence = perspective["alignment_confidence"]
        reference_answer_layer = render_blank_answer_layer(template=template, scale=CANVAS_SCALE)
        difference_map = build_difference_map(
            warped_gray=warped_gray,
            reference_answer_layer=reference_answer_layer,
        )

        barcode_match = recognize_exam_sheet(
            warped_gray,
            template,
            exam_sheets,
            detector_mode=detector_mode,
            barcode_model=registry.barcode_model,
        )
        measurements_by_question = measure_bubbles(
            warped_gray=warped_gray,
            difference_gray=difference_map["difference_gray"],
            difference_binary=difference_map["difference_binary"],
            template=template,
        )
        detection_payload_classic = build_detection_payload_classic(
            measurements_by_question=measurements_by_question,
            template=template,
        )
        if detector_mode == "hybrid_ml" and registry.bubble_model is not None:
            detection_payload = build_detection_payload_hybrid(
                measurements_by_question=measurements_by_question,
                warped_gray=warped_gray,
                template=template,
                bubble_model=registry.bubble_model,
                classic_payload=detection_payload_classic,
            )
        else:
            detection_payload = {
                **detection_payload_classic,
                "stageConfidence": 0.0,
                "questionsResolvedByModel": 0,
                "questionsFallbackToClassic": template.total_questions,
            }
        answer_payload = apply_answer_key_to_detection(
            detection_payload=detection_payload,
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
        stage_confidences = {
            "alignment": round(alignment_confidence, 4),
            "marker": round(float(perspective.get("marker_confidence", 0.0) or 0.0), 4),
            "barcodeLocalization": round(
                float(barcode_match.get("barcode_localization_confidence", 0.0) or 0.0),
                4,
            ),
            "identity": round(barcode_match["identity_confidence"], 4),
            "bubbleClassification": round(
                float(detection_payload.get("stageConfidence", 0.0) or 0.0),
                4,
            ),
        }
        failure_stage = determine_failure_stage(
            alignment_confidence=alignment_confidence,
            barcode_match=barcode_match,
            answer_payload=answer_payload,
        )
        debug_payload = {
            "alignmentConfidence": round(alignment_confidence, 4),
            "alignmentMode": perspective["alignment_mode"],
            "templateType": template.template_type,
            "contrastScore": round(contrast_score, 4),
            "differenceSignal": round(float(np.mean(difference_map["difference_gray"]) / 255.0), 4),
            "documentSize": {
                "width": int(warped_color.shape[1]),
                "height": int(warped_color.shape[0]),
            },
            "barcodeLocalizationSource": barcode_match.get("barcode_localization_source"),
            "barcodeRoi": barcode_match.get("barcode_roi"),
            "questionsResolvedByModel": int(detection_payload.get("questionsResolvedByModel", 0) or 0),
            "questionsFallbackToClassic": int(detection_payload.get("questionsFallbackToClassic", 0) or 0),
        }
        if self.debug_dump_enabled:
            try:
                debug_dump = self._write_debug_dump(
                    exam_id=exam_id,
                    template_type=template.template_type,
                    detector_mode=detector_mode,
                    is_normalized_input=is_normalized_input,
                    original_color=original_image,
                    warped_gray=warped_gray,
                    warped_color=warped_color,
                    reference_answer_layer=reference_answer_layer,
                    warped_normalized=difference_map["warped_normalized"],
                    reference_normalized=difference_map["reference_normalized"],
                    difference_gray=difference_map["difference_gray"],
                    difference_binary=difference_map["difference_binary"],
                    barcode_roi=barcode_match.get("barcode_roi"),
                    review_reasons=review_reasons,
                    stage_confidences=stage_confidences,
                    debug_payload=debug_payload,
                    failure_stage=failure_stage,
                )
            except Exception as error:  # pragma: no cover - dump no debe romper el análisis
                debug_payload["debugDumpError"] = str(error)
            else:
                if debug_dump is not None:
                    debug_payload["debugDumpDir"] = debug_dump["dumpDir"]
                    debug_payload["debugDumpFiles"] = debug_dump["files"]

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
            "normalizedPreviewJpegBase64": encode_preview_jpeg_base64(warped_color),
            "detectorMode": detector_mode,
            "modelVersions": registry.model_versions,
            "stageConfidences": stage_confidences,
            "failureStage": failure_stage,
            "failureMessage": None,
            "debug": debug_payload,
        }

    def _write_debug_dump(
        self,
        *,
        exam_id: str | None,
        template_type: str,
        detector_mode: str,
        is_normalized_input: bool,
        original_color: np.ndarray,
        warped_gray: np.ndarray,
        warped_color: np.ndarray,
        reference_answer_layer: np.ndarray,
        warped_normalized: np.ndarray,
        reference_normalized: np.ndarray,
        difference_gray: np.ndarray,
        difference_binary: np.ndarray,
        barcode_roi: Optional[dict[str, int]],
        review_reasons: list[str],
        stage_confidences: dict[str, float],
        debug_payload: dict[str, Any],
        failure_stage: Optional[str],
    ) -> Optional[dict[str, Any]]:
        if not self.debug_dump_enabled:
            return None

        base_dir = Path(self.debug_dump_dir or Path.cwd() / "debug" / "omr-dumps")
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S-%fZ")
        exam_token = sanitize_debug_token(exam_id or template_type or "omr-scan")
        dump_dir = base_dir / f"{timestamp}-{exam_token}"
        dump_dir.mkdir(parents=True, exist_ok=True)

        saved_files: dict[str, str] = {}
        saved_files["originalInput"] = save_debug_image(dump_dir / "original_input.jpg", original_color)
        saved_files["warpedColor"] = save_debug_image(dump_dir / "warped_color.jpg", warped_color)
        saved_files["warpedGray"] = save_debug_image(dump_dir / "warped_gray.png", warped_gray)
        saved_files["referenceAnswerLayer"] = save_debug_image(
            dump_dir / "reference_answer_layer.png",
            reference_answer_layer,
        )
        saved_files["warpedNormalized"] = save_debug_image(
            dump_dir / "warped_normalized.png",
            warped_normalized,
        )
        saved_files["referenceNormalized"] = save_debug_image(
            dump_dir / "reference_normalized.png",
            reference_normalized,
        )
        saved_files["differenceGray"] = save_debug_image(
            dump_dir / "difference_gray.png",
            difference_gray,
        )
        saved_files["differenceBinary"] = save_debug_image(
            dump_dir / "difference_binary.png",
            difference_binary,
        )

        if barcode_roi is not None:
            x0 = max(0, int(barcode_roi.get("x0", 0)))
            y0 = max(0, int(barcode_roi.get("y0", 0)))
            x1 = min(warped_gray.shape[1], int(barcode_roi.get("x1", warped_gray.shape[1])))
            y1 = min(warped_gray.shape[0], int(barcode_roi.get("y1", warped_gray.shape[0])))
            if x1 > x0 and y1 > y0:
                saved_files["barcodeRoi"] = save_debug_image(
                    dump_dir / "barcode_roi.png",
                    warped_gray[y0:y1, x0:x1],
                )

        metadata = {
            "examId": exam_id,
            "templateType": template_type,
            "detectorMode": detector_mode,
            "isNormalizedInput": is_normalized_input,
            "failureStage": failure_stage,
            "reviewReasons": review_reasons,
            "stageConfidences": stage_confidences,
            "debug": debug_payload,
            "savedAt": datetime.now(timezone.utc).isoformat(),
        }
        metadata_path = dump_dir / "metadata.json"
        metadata_path.write_text(
            json.dumps(metadata, ensure_ascii=True, indent=2),
            encoding="utf-8",
        )
        saved_files["metadata"] = str(metadata_path)

        return {
            "dumpDir": str(dump_dir),
            "files": saved_files,
        }


def decode_image(image_bytes: bytes) -> Optional[np.ndarray]:
    buffer = np.frombuffer(image_bytes, dtype=np.uint8)
    if buffer.size == 0:
        return None
    return cv2.imdecode(buffer, cv2.IMREAD_COLOR)


def detect_and_warp_document(
    grayscale: np.ndarray,
    template: SheetTemplate,
    *,
    is_normalized_input: bool = False,
    detector_mode: str = "classic",
    marker_model: Optional[MarkerPatchModel] = None,
) -> dict[str, Any]:
    if is_normalized_input:
        return detect_and_warp_normalized_document(
            grayscale,
            template,
            detector_mode=detector_mode,
            marker_model=marker_model,
        )

    alignment_mode = "markers"
    marker_confidence = 0.0
    try:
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
        marker_confidence = 1.0
        dst_points = np.array(
            [
                scale_point(template.reference_centers["top_left"]),
                scale_point(template.reference_centers["top_right"]),
                scale_point(template.reference_centers["bottom_right"]),
                scale_point(template.reference_centers["bottom_left"]),
            ],
            dtype=np.float32,
        )
    except ValueError:
        if detector_mode == "hybrid_ml" and marker_model is not None:
            marker_points, marker_confidence = detect_reference_markers_with_model(
                grayscale,
                template,
                marker_model,
            )
        else:
            marker_points = None

        if marker_points is not None:
            alignment_mode = "marker_model"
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
        else:
            alignment_mode = "image"
            src_points = detect_page_corners(grayscale)
            dst_points = np.array(
                [
                    (0.0, 0.0),
                    (float(CANVAS_WIDTH - 1), 0.0),
                    (float(CANVAS_WIDTH - 1), float(CANVAS_HEIGHT - 1)),
                    (0.0, float(CANVAS_HEIGHT - 1)),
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
    base_confidence = max(0.0, min(1.0, 1.0 - normalized_error * 3.2))
    if alignment_mode == "markers":
        # Cuando localizamos las 4 marcas impresas y la homografía queda estable,
        # la comparación de "spread" entre imagen fuente y canvas penaliza de más.
        marker_geometry_confidence = estimate_marker_geometry_confidence(src_points)
        alignment_confidence = max(0.8, min(0.98, marker_geometry_confidence))
    else:
        alignment_confidence = max(0.45, min(0.78, base_confidence))

    return {
        "warped_gray": warped_gray,
        "warped_color": warped_color,
        "alignment_confidence": alignment_confidence,
        "alignment_mode": alignment_mode,
        "marker_confidence": marker_confidence,
    }


def detect_and_warp_normalized_document(
    grayscale: np.ndarray,
    template: SheetTemplate,
    *,
    detector_mode: str = "classic",
    marker_model: Optional[MarkerPatchModel] = None,
) -> dict[str, Any]:
    dst_points = np.array(
        [
            scale_point(template.reference_centers["top_left"]),
            scale_point(template.reference_centers["top_right"]),
            scale_point(template.reference_centers["bottom_right"]),
            scale_point(template.reference_centers["bottom_left"]),
        ],
        dtype=np.float32,
    )

    marker_confidence = 0.0
    try:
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
        marker_confidence = 1.0
        affine_transform, _ = cv2.estimateAffinePartial2D(
            src_points,
            dst_points,
            method=cv2.LMEDS,
        )
        if affine_transform is None:
            raise ValueError("No fue posible calcular el ajuste afin.")

        warped_gray = cv2.warpAffine(
            grayscale,
            affine_transform,
            (CANVAS_WIDTH, CANVAS_HEIGHT),
            flags=cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_REPLICATE,
        )
        transformed_points = cv2.transform(
            src_points.reshape(-1, 1, 2),
            affine_transform,
        ).reshape(-1, 2)
        point_errors = np.linalg.norm(transformed_points - dst_points, axis=1)
        average_error = float(np.mean(point_errors)) if point_errors.size else 0.0
        normalized_error = average_error / max(float(min(CANVAS_WIDTH, CANVAS_HEIGHT)), 1.0)
        alignment_confidence = max(0.72, min(1.0, 1.0 - normalized_error * 14.0))
        alignment_mode = "normalized_affine"
    except ValueError:
        marker_points = None
        if detector_mode == "hybrid_ml" and marker_model is not None:
            marker_points, marker_confidence = detect_reference_markers_with_model(
                grayscale,
                template,
                marker_model,
            )

        if marker_points is not None:
            src_points = np.array(
                [
                    marker_points["top_left"],
                    marker_points["top_right"],
                    marker_points["bottom_right"],
                    marker_points["bottom_left"],
                ],
                dtype=np.float32,
            )
            affine_transform, _ = cv2.estimateAffinePartial2D(
                src_points,
                dst_points,
                method=cv2.LMEDS,
            )
            if affine_transform is not None:
                warped_gray = cv2.warpAffine(
                    grayscale,
                    affine_transform,
                    (CANVAS_WIDTH, CANVAS_HEIGHT),
                    flags=cv2.INTER_LINEAR,
                    borderMode=cv2.BORDER_REPLICATE,
                )
                alignment_confidence = max(0.64, min(0.9, marker_confidence))
                alignment_mode = "normalized_marker_model"
            else:
                warped_gray = cv2.resize(
                    grayscale,
                    (CANVAS_WIDTH, CANVAS_HEIGHT),
                    interpolation=cv2.INTER_LINEAR,
                )
                alignment_confidence = 0.82
                alignment_mode = "normalized_resize"
        else:
            warped_gray = cv2.resize(
                grayscale,
                (CANVAS_WIDTH, CANVAS_HEIGHT),
                interpolation=cv2.INTER_LINEAR,
            )
            alignment_confidence = 0.82
            alignment_mode = "normalized_resize"

    warped_color = cv2.cvtColor(warped_gray, cv2.COLOR_GRAY2BGR)
    return {
        "warped_gray": warped_gray,
        "warped_color": warped_color,
        "alignment_confidence": alignment_confidence,
        "alignment_mode": alignment_mode,
        "marker_confidence": marker_confidence,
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
            if area < roi.size * 0.0012:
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
            best_center = detect_marker_by_darkest_patch(
                roi=roi,
                origin_x=x0,
                origin_y=y0,
                corner_name=name,
                width=width,
                height=height,
            )

        if best_center is None:
            raise ValueError("No fue posible alinear la hoja con los marcadores negros.")

        detected[name] = best_center

    return detected


def detect_reference_markers_with_model(
    grayscale: np.ndarray,
    template: SheetTemplate,
    marker_model: MarkerPatchModel,
) -> tuple[Optional[dict[str, tuple[float, float]]], float]:
    height, width = grayscale.shape[:2]
    corner_boxes = {
        "top_left": (0, 0, int(width * 0.22), int(height * 0.22)),
        "top_right": (int(width * 0.78), 0, width, int(height * 0.22)),
        "bottom_left": (0, int(height * 0.78), int(width * 0.22), height),
        "bottom_right": (int(width * 0.78), int(height * 0.78), width, height),
    }
    patch_size = max(
        int(round(REFERENCE_MARK_SIZE * CANVAS_SCALE * 1.9)),
        int(round(min(width, height) * 0.03)),
    )
    step = max(6, patch_size // 4)
    detected: dict[str, tuple[float, float]] = {}
    confidences: list[float] = []

    for name, (x0, y0, x1, y1) in corner_boxes.items():
        roi = grayscale[y0:y1, x0:x1]
        if roi.size == 0:
            return None, 0.0
        best_center: Optional[tuple[float, float]] = None
        best_confidence = 0.0

        for center_y in range(y0 + patch_size // 2, max(y1 - patch_size // 2, y0 + patch_size // 2) + 1, step):
            for center_x in range(x0 + patch_size // 2, max(x1 - patch_size // 2, x0 + patch_size // 2) + 1, step):
                patch = extract_square_patch(
                    grayscale,
                    center_x=center_x,
                    center_y=center_y,
                    radius=patch_size / 2,
                )
                features = build_marker_feature_vector(
                    patch_gray=normalize_document_lighting(patch),
                    template_type=template.template_type,
                )
                prediction = marker_model.predict(features)
                confidence = prediction.probabilities.get("marker", 0.0)
                if confidence > best_confidence:
                    best_confidence = confidence
                    best_center = (float(center_x), float(center_y))

        if best_center is None or best_confidence < 0.55:
            return None, 0.0

        detected[name] = best_center
        confidences.append(best_confidence)

    return detected, float(np.mean(confidences)) if confidences else 0.0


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


def estimate_marker_geometry_confidence(src_points: np.ndarray) -> float:
    if src_points.shape != (4, 2):
        return 0.8

    top = math.dist(src_points[0], src_points[1])
    right = math.dist(src_points[1], src_points[2])
    bottom = math.dist(src_points[2], src_points[3])
    left = math.dist(src_points[3], src_points[0])
    diagonal_a = math.dist(src_points[0], src_points[2])
    diagonal_b = math.dist(src_points[1], src_points[3])

    def balanced_ratio(a: float, b: float) -> float:
        maximum = max(a, b, 1.0)
        return max(0.0, min(1.0, 1.0 - abs(a - b) / maximum))

    horizontal_balance = balanced_ratio(top, bottom)
    vertical_balance = balanced_ratio(left, right)
    diagonal_balance = balanced_ratio(diagonal_a, diagonal_b)

    area = abs(float(cv2.contourArea(src_points.astype(np.float32))))
    x0 = float(np.min(src_points[:, 0]))
    y0 = float(np.min(src_points[:, 1]))
    x1 = float(np.max(src_points[:, 0]))
    y1 = float(np.max(src_points[:, 1]))
    bounding_area = max((x1 - x0) * (y1 - y0), 1.0)
    rectangularity = max(0.0, min(1.0, area / bounding_area))

    return max(
        0.72,
        min(
            0.98,
            0.72
            + horizontal_balance * 0.1
            + vertical_balance * 0.1
            + diagonal_balance * 0.04
            + rectangularity * 0.02,
        ),
    )


def detect_marker_by_darkest_patch(
    *,
    roi: np.ndarray,
    origin_x: int,
    origin_y: int,
    corner_name: str,
    width: int,
    height: int,
) -> Optional[tuple[float, float]]:
    if roi.size == 0:
        return None

    normalized = normalize_document_lighting(roi)
    darkness = 255 - normalized
    patch_size = max(6, int(round(min(width, height) * 0.018)))
    if patch_size * 2 >= min(roi.shape[:2]):
        patch_size = max(4, int(round(min(roi.shape[:2]) * 0.18)))
    blurred = cv2.blur(darkness, (patch_size, patch_size))
    _, max_value, _, max_loc = cv2.minMaxLoc(blurred)
    if max_value < 24:
        return None

    center = (
        float(origin_x + max_loc[0] + patch_size / 2),
        float(origin_y + max_loc[1] + patch_size / 2),
    )
    target = expected_corner_target(corner_name, width, height)
    if math.dist(center, target) > min(width, height) * 0.18:
        return None
    return center


def detect_page_corners(grayscale: np.ndarray) -> np.ndarray:
    height, width = grayscale.shape[:2]
    inset = max(3.0, min(width, height) * 0.006)
    return np.array(
        [
            (inset, inset),
            (width - inset, inset),
            (width - inset, height - inset),
            (inset, height - inset),
        ],
        dtype=np.float32,
    )


def build_difference_map(
    *,
    warped_gray: np.ndarray,
    reference_answer_layer: np.ndarray,
) -> dict[str, np.ndarray]:
    warped_normalized = normalize_document_lighting(warped_gray)
    reference_normalized = normalize_document_lighting(reference_answer_layer)
    difference_gray = cv2.subtract(reference_normalized, warped_normalized)
    difference_gray = cv2.GaussianBlur(difference_gray, (5, 5), 0)
    _, difference_binary = cv2.threshold(
        difference_gray,
        0,
        255,
        cv2.THRESH_BINARY + cv2.THRESH_OTSU,
    )

    return {
        "warped_normalized": warped_normalized,
        "reference_normalized": reference_normalized,
        "difference_gray": difference_gray,
        "difference_binary": difference_binary,
    }


def normalize_document_lighting(image: np.ndarray) -> np.ndarray:
    blurred = cv2.GaussianBlur(image, (0, 0), sigmaX=18, sigmaY=18)
    normalized = cv2.divide(image, blurred, scale=255)
    return cv2.normalize(normalized, None, 0, 255, cv2.NORM_MINMAX)


def recognize_exam_sheet(
    warped_gray: np.ndarray,
    template: SheetTemplate,
    exam_sheets: list[ExamSheetEntry],
    *,
    detector_mode: str = "classic",
    barcode_model: Optional[BarcodeWindowModel] = None,
) -> dict[str, Any]:
    localization = localize_barcode_roi(
        warped_gray=warped_gray,
        template=template,
        detector_mode=detector_mode,
        barcode_model=barcode_model,
    )
    x0 = localization.x0
    y0 = localization.y0
    x1 = localization.x1
    y1 = localization.y1
    roi = warped_gray[y0:y1, x0:x1]
    barcode_match = match_exam_sheet_from_barcode(
        roi,
        exam_sheets,
        template_type=template.template_type,
    )
    matched_sheet = barcode_match.sheet

    return {
        "identity_confidence": barcode_match.confidence,
        "recognized_sheet_code": barcode_match.observed_code,
        "recognized_exam_sheet_id": matched_sheet.id if matched_sheet else None,
        "recognized_student_code": matched_sheet.student.student_code if matched_sheet else None,
        "recognized_student_name": matched_sheet.student.full_name if matched_sheet else None,
        "barcode_localization_confidence": localization.confidence,
        "barcode_localization_source": localization.source,
        "barcode_roi": {
            "x0": x0,
            "y0": y0,
            "x1": x1,
            "y1": y1,
        },
    }


def localize_barcode_roi(
    *,
    warped_gray: np.ndarray,
    template: SheetTemplate,
    detector_mode: str,
    barcode_model: Optional[BarcodeWindowModel],
) -> BarcodeLocalizationResult:
    barcode = template.barcode_region
    x_padding = 18 if template.template_type == "SIMULACRO_ICFES_V2_VERTICAL" else 8
    y_padding = 14 if template.template_type == "SIMULACRO_ICFES_V2_VERTICAL" else 6
    expected_x0 = max(0, int(round(barcode.x * CANVAS_SCALE)) - x_padding)
    expected_y0 = max(0, int(round(barcode.y * CANVAS_SCALE)) - y_padding)
    expected_x1 = min(
        warped_gray.shape[1],
        int(round((barcode.x + barcode.width) * CANVAS_SCALE)) + x_padding,
    )
    expected_y1 = min(
        warped_gray.shape[0],
        int(round((barcode.y + barcode.height) * CANVAS_SCALE)) + y_padding,
    )
    fallback = BarcodeLocalizationResult(
        x0=expected_x0,
        y0=expected_y0,
        x1=expected_x1,
        y1=expected_y1,
        confidence=0.0,
        source="template",
    )
    if detector_mode != "hybrid_ml" or barcode_model is None:
        return fallback

    candidate_windows = generate_barcode_candidate_windows(
        warped_gray=warped_gray,
        expected_window=fallback,
    )
    best_result = fallback
    best_probability = 0.0

    for candidate in candidate_windows:
        roi = normalize_document_lighting(
            warped_gray[candidate.y0:candidate.y1, candidate.x0:candidate.x1]
        )
        features = build_barcode_feature_vector(
            roi_gray=roi,
            template_type=template.template_type,
        )
        prediction = barcode_model.predict(features)
        probability = prediction.probabilities.get("barcode", 0.0)
        if probability > best_probability:
            best_probability = probability
            best_result = BarcodeLocalizationResult(
                x0=candidate.x0,
                y0=candidate.y0,
                x1=candidate.x1,
                y1=candidate.y1,
                confidence=float(probability),
                source="barcode_model",
            )

    if best_probability < 0.58:
        return fallback
    return best_result


def generate_barcode_candidate_windows(
    *,
    warped_gray: np.ndarray,
    expected_window: BarcodeLocalizationResult,
) -> list[BarcodeLocalizationResult]:
    width = expected_window.x1 - expected_window.x0
    height = expected_window.y1 - expected_window.y0
    candidates: list[BarcodeLocalizationResult] = [expected_window]
    for scale in (0.9, 1.0, 1.1, 1.18):
        scaled_width = int(round(width * scale))
        scaled_height = int(round(height * scale))
        for shift_y in (-18, -10, 0, 10, 18):
            for shift_x in (-28, -18, -10, 0, 10, 18, 28):
                center_x = (expected_window.x0 + expected_window.x1) / 2 + shift_x
                center_y = (expected_window.y0 + expected_window.y1) / 2 + shift_y
                x0 = max(0, int(round(center_x - scaled_width / 2)))
                y0 = max(0, int(round(center_y - scaled_height / 2)))
                x1 = min(warped_gray.shape[1], x0 + scaled_width)
                y1 = min(warped_gray.shape[0], y0 + scaled_height)
                if x1 - x0 < max(40, width * 0.75) or y1 - y0 < max(12, height * 0.7):
                    continue
                candidates.append(
                    BarcodeLocalizationResult(
                        x0=x0,
                        y0=y0,
                        x1=x1,
                        y1=y1,
                        confidence=0.0,
                        source="candidate",
                    )
                )
    return candidates


def measure_bubbles(
    *,
    warped_gray: np.ndarray,
    difference_gray: np.ndarray,
    difference_binary: np.ndarray,
    template: SheetTemplate,
) -> dict[int, list[BubbleMeasurement]]:
    by_question: dict[int, list[BubbleMeasurement]] = {}
    for bubble in template.bubbles:
        center_x = bubble.x * CANVAS_SCALE
        center_y = bubble.y * CANVAS_SCALE
        radius = bubble.radius * CANVAS_SCALE

        measurement = refine_bubble_measurement(
            warped_gray=warped_gray,
            difference_gray=difference_gray,
            difference_binary=difference_binary,
            template=template,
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
    difference_gray: np.ndarray,
    difference_binary: np.ndarray,
    template: SheetTemplate,
    bubble: BubbleRegion,
    center_x: float,
    center_y: float,
    radius: float,
) -> BubbleMeasurement:
    profile = template.detection_profile
    expected_center_x = bubble.x * CANVAS_SCALE
    expected_center_y = bubble.y * CANVAS_SCALE
    expected_radius = bubble.radius * CANVAS_SCALE

    best_measurement: Optional[BubbleMeasurement] = None
    best_adjusted_score = -999.0

    for radius_scale in profile.radius_scales:
        candidate_radius = expected_radius * radius_scale
        step = expected_radius * 0.22
        for offset_y in profile.candidate_offsets:
            for offset_x in profile.candidate_offsets:
                candidate_center_x = center_x + offset_x * step
                candidate_center_y = center_y + offset_y * step
                measurement = evaluate_bubble(
                    warped_gray=warped_gray,
                    difference_gray=difference_gray,
                    difference_binary=difference_binary,
                    template=template,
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
                adjusted_score = (
                    measurement.score
                    + measurement.center_darkness * 0.22
                    + measurement.inner_dark_ratio * 0.12
                    - expected_distance / max(expected_radius * 18.0, 1.0)
                    - radius_error / max(expected_radius * 14.0, 1.0)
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
    difference_gray: np.ndarray,
    difference_binary: np.ndarray,
    template: SheetTemplate,
    bubble: BubbleRegion,
    center_x: float,
    center_y: float,
    radius: float,
) -> BubbleMeasurement:
    profile = template.detection_profile
    pad = int(radius * 1.7)
    x0 = max(0, int(round(center_x)) - pad)
    y0 = max(0, int(round(center_y)) - pad)
    x1 = min(difference_gray.shape[1], int(round(center_x)) + pad)
    y1 = min(difference_gray.shape[0], int(round(center_y)) + pad)

    patch_gray = warped_gray[y0:y1, x0:x1]
    patch_difference_gray = difference_gray[y0:y1, x0:x1]
    patch_difference_binary = difference_binary[y0:y1, x0:x1]
    yy, xx = np.ogrid[y0:y1, x0:x1]
    distance = np.sqrt((xx - center_x) ** 2 + (yy - center_y) ** 2)

    inner_mask = distance <= radius * profile.inner_mask_ratio
    core_mask = distance <= radius * profile.core_mask_ratio
    ring_mask = (distance >= radius * profile.ring_inner_ratio) & (
        distance <= radius * profile.ring_outer_ratio
    )
    halo_mask = (distance >= radius * profile.halo_inner_ratio) & (
        distance <= radius * profile.halo_outer_ratio
    )

    inner_dark_ratio = ratio_from_binary(patch_difference_binary, inner_mask)
    core_dark_ratio = ratio_from_binary(patch_difference_binary, core_mask)
    ring_dark_ratio = ratio_from_binary(patch_difference_binary, ring_mask)
    halo_dark_ratio = ratio_from_binary(patch_difference_binary, halo_mask)
    center_darkness = mean_signal(patch_difference_gray, core_mask)
    inner_signal = mean_signal(patch_difference_gray, inner_mask)
    raw_inner_darkness = mean_darkness(patch_gray, inner_mask)

    score = (
        inner_signal * 1.15
        + center_darkness * 0.95
        + inner_dark_ratio * 0.72
        + core_dark_ratio * 0.48
        + raw_inner_darkness * 0.2
        - ring_dark_ratio * 0.36
        - halo_dark_ratio * 0.2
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
        raw_inner_darkness=float(raw_inner_darkness),
    )


def extract_square_patch(
    image: np.ndarray,
    *,
    center_x: float,
    center_y: float,
    radius: float,
) -> np.ndarray:
    pad = max(2, int(round(radius)))
    x0 = max(0, int(round(center_x)) - pad)
    y0 = max(0, int(round(center_y)) - pad)
    x1 = min(image.shape[1], int(round(center_x)) + pad)
    y1 = min(image.shape[0], int(round(center_y)) + pad)
    return image[y0:y1, x0:x1]


def ratio_from_binary(
    patch_binary: np.ndarray,
    mask: np.ndarray,
) -> float:
    if patch_binary.size == 0:
        return 0.0
    pixels = patch_binary[mask]
    if pixels.size == 0:
        return 0.0
    return float((pixels > 0).mean())


def mean_signal(
    patch_gray: np.ndarray,
    mask: np.ndarray,
) -> float:
    if patch_gray.size == 0:
        return 0.0
    pixels = patch_gray[mask]
    if pixels.size == 0:
        return 0.0
    return float(pixels.astype(np.float32).mean() / 255.0)


def mean_darkness(
    patch_gray: np.ndarray,
    mask: np.ndarray,
) -> float:
    if patch_gray.size == 0:
        return 0.0
    pixels = patch_gray[mask]
    if pixels.size == 0:
        return 0.0
    return float((255.0 - pixels.astype(np.float32)).mean() / 255.0)


def clamp_unit_interval(value: float) -> float:
    return max(0.0, min(1.0, float(value)))


def normalize_between(value: float, start: float, end: float) -> float:
    if end <= start:
        return 1.0 if value >= end else 0.0
    return clamp_unit_interval((float(value) - float(start)) / (float(end) - float(start)))


def normalize_selected_options(answer: dict[str, Any]) -> list[str]:
    normalized: list[str] = []
    seen: set[str] = set()
    raw_options = answer.get("selectedOptions")
    if isinstance(raw_options, list):
        for item in raw_options:
            option = str(item or "").strip().upper()
            if option and option not in seen:
                normalized.append(option)
                seen.add(option)

    selected_option = str(answer.get("selectedOption", "") or "").strip().upper()
    if selected_option and selected_option not in seen:
        normalized.insert(0, selected_option)

    return normalized


def build_absolute_question_resolution(
    *,
    assessments: list[BubbleActivationAssessment],
    blank_confidence: float,
) -> dict[str, Any]:
    ordered = sorted(
        assessments,
        key=lambda item: (
            item.mark_confidence,
            item.review_confidence,
            item.measurement.score,
        ),
        reverse=True,
    )
    marked = [
        item for item in ordered if item.mark_confidence >= MARKED_ACTIVATION_THRESHOLD
    ]
    if len(marked) >= 2:
        selected_options = [
            item.measurement.bubble.option
            for item in marked
        ]
        return {
            "state": "multiple",
            "selectedOption": selected_options[0],
            "selectedOptions": selected_options,
            "confidence": float(marked[1].mark_confidence),
        }

    if len(marked) == 1:
        best = marked[0]
        return {
            "state": "filled",
            "selectedOption": best.measurement.bubble.option,
            "selectedOptions": [best.measurement.bubble.option],
            "confidence": float(best.mark_confidence),
        }

    review_candidates = [
        item for item in ordered if item.review_confidence >= REVIEW_ACTIVATION_THRESHOLD
    ]
    if review_candidates:
        selected_options = [
            item.measurement.bubble.option
            for item in review_candidates
        ]
        return {
            "state": "ambiguous",
            "selectedOption": selected_options[0],
            "selectedOptions": selected_options,
            "confidence": float(review_candidates[0].review_confidence),
        }

    return {
        "state": "blank",
        "selectedOption": None,
        "selectedOptions": [],
        "confidence": clamp_unit_interval(blank_confidence),
    }


def build_classic_activation_assessments(
    *,
    measurements: list[BubbleMeasurement],
    profile: Any,
    fill_threshold: float,
    ambiguity_margin: float,
) -> list[BubbleActivationAssessment]:
    assessments: list[BubbleActivationAssessment] = []
    score_gate = max(fill_threshold, profile.absolute_fill_score_floor)
    score_span = max(ambiguity_margin * 2.6, score_gate * 0.55, 0.028)
    inner_span = max(profile.absolute_inner_ratio_min * 3.6, 0.018)
    center_span = max(profile.absolute_center_darkness_min * 3.6, 0.024)
    raw_gate = max(profile.rescued_raw_darkness_min * 0.72, 0.06)
    raw_span = max(profile.rescued_raw_darkness_min * 0.9, 0.14)

    for measurement in measurements:
        absolute_fill = (
            measurement.score >= score_gate
            and measurement.inner_dark_ratio >= profile.absolute_inner_ratio_min
            and measurement.center_darkness >= profile.absolute_center_darkness_min
        )
        rescued_fill = (
            measurement.raw_inner_darkness >= max(
                profile.rescued_raw_darkness_min + 0.08,
                profile.rescued_raw_darkness_min * 1.45,
            )
            and measurement.center_darkness >= profile.rescued_center_darkness_min
            and measurement.score >= max(score_gate * 0.72, score_gate - ambiguity_margin)
            and (
                measurement.inner_dark_ratio >= profile.absolute_inner_ratio_min * 0.75
                or measurement.score >= score_gate + ambiguity_margin * 1.5
            )
        )

        strong_score = normalize_between(
            measurement.score,
            score_gate * 0.92,
            score_gate + score_span,
        )
        strong_inner = normalize_between(
            measurement.inner_dark_ratio,
            profile.absolute_inner_ratio_min * 0.92,
            profile.absolute_inner_ratio_min + inner_span,
        )
        strong_center = normalize_between(
            measurement.center_darkness,
            profile.absolute_center_darkness_min * 0.92,
            profile.absolute_center_darkness_min + center_span,
        )
        strong_raw = normalize_between(
            measurement.raw_inner_darkness,
            raw_gate,
            profile.rescued_raw_darkness_min + raw_span,
        )
        mark_confidence = clamp_unit_interval(
            strong_score * 0.5
            + strong_inner * 0.18
            + strong_center * 0.18
            + strong_raw * 0.14
        )
        if absolute_fill or rescued_fill:
            mark_confidence = max(mark_confidence, MARKED_ACTIVATION_THRESHOLD)
        else:
            mark_confidence = min(mark_confidence, MARKED_ACTIVATION_THRESHOLD - 0.01)

        soft_score = normalize_between(
            measurement.score,
            score_gate * 0.62,
            score_gate + score_span * 0.35,
        )
        soft_inner = normalize_between(
            measurement.inner_dark_ratio,
            profile.absolute_inner_ratio_min * 0.62,
            profile.absolute_inner_ratio_min + inner_span * 0.55,
        )
        soft_center = normalize_between(
            measurement.center_darkness,
            profile.absolute_center_darkness_min * 0.62,
            profile.absolute_center_darkness_min + center_span * 0.55,
        )
        soft_raw = normalize_between(
            measurement.raw_inner_darkness,
            raw_gate * 0.86,
            profile.rescued_raw_darkness_min + raw_span * 0.42,
        )
        review_confidence = max(
            mark_confidence,
            clamp_unit_interval(
                soft_score * 0.46
                + soft_inner * 0.18
                + soft_center * 0.18
                + soft_raw * 0.18
            ),
        )
        empty_confidence = clamp_unit_interval(
            1.0 - max(mark_confidence, review_confidence * 0.92)
        )
        assessments.append(
            BubbleActivationAssessment(
                measurement=measurement,
                mark_confidence=float(mark_confidence),
                review_confidence=float(review_confidence),
                empty_confidence=float(empty_confidence),
            )
        )

    return assessments


def build_detection_payload_classic(
    *,
    measurements_by_question: dict[int, list[BubbleMeasurement]],
    template: SheetTemplate,
) -> dict[str, Any]:
    all_scores = np.array(
        [
            measurement.score
            for measurements in measurements_by_question.values()
            for measurement in measurements
        ],
        dtype=np.float32,
    )
    profile = template.detection_profile
    median_score = float(np.median(all_scores)) if all_scores.size else 0.0
    mad_score = float(np.median(np.abs(all_scores - median_score))) if all_scores.size else 0.0
    fill_threshold = median_score + max(
        profile.fill_threshold_floor,
        mad_score * profile.fill_threshold_mad_multiplier,
    )
    ambiguity_margin = max(
        profile.ambiguity_margin_floor,
        mad_score * profile.ambiguity_margin_mad_multiplier,
    )

    answers: list[dict[str, Any]] = []
    detected_count = 0
    blank_count = 0
    ambiguous_count = 0
    multiple_count = 0

    for question_number in range(1, template.total_questions + 1):
        measurements = list(measurements_by_question.get(question_number, []))
        assessments = build_classic_activation_assessments(
            measurements=measurements,
            profile=profile,
            fill_threshold=fill_threshold,
            ambiguity_margin=ambiguity_margin,
        )
        question_answer = build_absolute_question_resolution(
            assessments=assessments,
            blank_confidence=0.0,
        )
        state = str(question_answer["state"])
        confidence = float(question_answer["confidence"])
        selected_option = question_answer.get("selectedOption")
        selected_options = question_answer.get("selectedOptions", [])
        is_correct: Optional[bool] = None

        if state == "filled":
            detected_count += 1
        elif state == "blank":
            blank_count += 1
        elif state == "multiple":
            multiple_count += 1
        else:
            ambiguous_count += 1

        answers.append(
            {
                "questionNumber": question_number,
                "state": state,
                "confidence": round(confidence, 4),
                "selectedOption": selected_option,
                "selectedOptions": selected_options,
                "isCorrect": is_correct,
            }
        )

    return {
        "answers": answers,
        "detectedCount": detected_count,
        "blankCount": blank_count,
        "ambiguousCount": ambiguous_count,
        "multipleCount": multiple_count,
    }


def build_detection_payload_hybrid(
    *,
    measurements_by_question: dict[int, list[BubbleMeasurement]],
    warped_gray: np.ndarray,
    template: SheetTemplate,
    bubble_model: BubbleFillModel,
    classic_payload: dict[str, Any],
) -> dict[str, Any]:
    classic_answers_by_question = {
        int(answer["questionNumber"]): answer
        for answer in classic_payload["answers"]
    }
    answers: list[dict[str, Any]] = []
    detected_count = 0
    blank_count = 0
    ambiguous_count = 0
    multiple_count = 0
    questions_resolved_by_model = 0
    questions_fallback_to_classic = 0
    confidence_total = 0.0

    for question_number in range(1, template.total_questions + 1):
        measurements = measurements_by_question.get(question_number, [])
        classic_answer = classic_answers_by_question.get(question_number, {})
        hybrid_answer = classify_question_with_bubble_model(
            measurements=measurements,
            warped_gray=warped_gray,
            template=template,
            bubble_model=bubble_model,
            classic_answer=classic_answer,
        )
        if hybrid_answer["decisionSource"] == "model":
            questions_resolved_by_model += 1
            confidence_total += hybrid_answer["confidence"]
        else:
            questions_fallback_to_classic += 1

        state = hybrid_answer["state"]
        if state == "filled":
            detected_count += 1
        elif state == "blank":
            blank_count += 1
        elif state == "multiple":
            multiple_count += 1
        else:
            ambiguous_count += 1

        answers.append(
            {
                "questionNumber": question_number,
                "state": state,
                "confidence": round(float(hybrid_answer["confidence"]), 4),
                "selectedOption": hybrid_answer.get("selectedOption"),
                "selectedOptions": hybrid_answer.get("selectedOptions", []),
                "isCorrect": None,
            }
        )

    stage_confidence = (
        confidence_total / questions_resolved_by_model
        if questions_resolved_by_model > 0
        else 0.0
    )
    return {
        "answers": answers,
        "detectedCount": detected_count,
        "blankCount": blank_count,
        "ambiguousCount": ambiguous_count,
        "multipleCount": multiple_count,
        "stageConfidence": round(float(stage_confidence), 4),
        "questionsResolvedByModel": questions_resolved_by_model,
        "questionsFallbackToClassic": questions_fallback_to_classic,
    }


def classify_question_with_bubble_model(
    *,
    measurements: list[BubbleMeasurement],
    warped_gray: Optional[np.ndarray] = None,
    template: SheetTemplate,
    bubble_model: BubbleFillModel,
    classic_answer: dict[str, Any],
) -> dict[str, Any]:
    assessments: list[BubbleActivationAssessment] = []
    for measurement in measurements:
        if getattr(bubble_model, "backend", "gaussian") == "micro_cnn":
            if warped_gray is None:
                raise ValueError("El backend micro_cnn requiere warped_gray para extraer el crop de burbuja.")
            crop = prepare_bubble_crop(
                warped_gray=warped_gray,
                measurement=measurement,
                input_size=int(getattr(bubble_model, "input_size", 32) or 32),
            )
            prediction = bubble_model.predict_crop(crop)
        else:
            features = build_bubble_feature_vector(
                measurement=measurement,
                template_type=template.template_type,
            )
            prediction = bubble_model.predict(features)
        assessments.append(
            BubbleActivationAssessment(
                measurement=measurement,
                mark_confidence=float(prediction.probabilities.get("filled", 0.0)),
                review_confidence=float(
                    max(
                        prediction.probabilities.get("filled", 0.0),
                        prediction.probabilities.get("uncertain", 0.0),
                    )
                ),
                empty_confidence=float(prediction.probabilities.get("empty", 0.0)),
            )
        )

    if not assessments:
        return {
            "state": "blank",
            "selectedOption": None,
            "selectedOptions": [],
            "confidence": 0.0,
            "decisionSource": "classic",
        }

    model_answer = {
        **build_absolute_question_resolution(
            assessments=assessments,
            blank_confidence=max(item.empty_confidence for item in assessments),
        ),
        "decisionSource": "model",
    }
    strong_switch_threshold = 0.78
    classic_state = str(classic_answer.get("state", "blank") or "blank")
    classic_selected_option = classic_answer.get("selectedOption")
    classic_selected_options = normalize_selected_options(classic_answer)
    classic_confidence = float(classic_answer.get("confidence", 0.0) or 0.0)

    if (
        model_answer["state"] == "multiple"
        and model_answer["confidence"] >= MARKED_ACTIVATION_THRESHOLD
    ):
        return model_answer
    if (
        classic_state == "multiple"
        and classic_confidence >= REVIEW_ACTIVATION_THRESHOLD
    ):
        return {
            "state": classic_state,
            "selectedOption": classic_selected_option,
            "selectedOptions": classic_selected_options,
            "confidence": classic_confidence,
            "decisionSource": "classic",
        }

    agreement = (
        model_answer["state"] == classic_state
        and model_answer.get("selectedOption") == classic_selected_option
        and normalize_selected_options(model_answer) == classic_selected_options
    )
    if agreement:
        return model_answer

    if classic_state == "filled" and classic_confidence >= 0.55:
        return {
            "state": classic_state,
            "selectedOption": classic_selected_option,
            "selectedOptions": classic_selected_options,
            "confidence": classic_confidence,
            "decisionSource": "classic",
        }

    should_switch = False
    if classic_state in {"blank", "ambiguous", "multiple"}:
        if model_answer["state"] == "filled" and model_answer["confidence"] >= max(
            strong_switch_threshold if classic_state == "blank" else 0.72,
            MARKED_ACTIVATION_THRESHOLD,
        ):
            should_switch = True
        elif model_answer["state"] in {"ambiguous", "multiple"} and model_answer["confidence"] >= 0.62:
            should_switch = True
    elif classic_confidence < 0.55 and model_answer["confidence"] >= 0.9:
        should_switch = True

    if should_switch:
        return model_answer

    return {
        "state": classic_state,
        "selectedOption": classic_selected_option,
        "selectedOptions": classic_selected_options,
        "confidence": classic_confidence,
        "decisionSource": "classic",
    }


def apply_answer_key_to_detection(
    *,
    detection_payload: dict[str, Any],
    measurements_by_question: dict[int, list[BubbleMeasurement]],
    answer_key: list[AnswerKeyEntry],
    template: SheetTemplate,
) -> dict[str, Any]:
    answer_key_by_question = {entry.question_number: entry for entry in answer_key}
    overlay_marks: list[dict[str, Any]] = []
    correct_count = 0
    incorrect_count = 0
    score = 0.0
    max_score = sum(entry.score_weight for entry in answer_key) if answer_key else float(template.total_questions)
    graded_answers: list[dict[str, Any]] = []

    for answer in detection_payload["answers"]:
        question_number = int(answer["questionNumber"])
        state = str(answer["state"])
        selected_option = answer.get("selectedOption")
        selected_options = normalize_selected_options(answer)
        confidence = float(answer.get("confidence", 0.0) or 0.0)
        is_correct: Optional[bool] = None
        measurements = measurements_by_question.get(question_number, [])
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
            if (
                is_correct is False
                and correct_option
                and template.template_type != "SIMULACRO_ICFES_V2_VERTICAL"
            ):
                overlay_marks.append(
                    build_overlay_mark(
                        measurement=find_measurement_for_option(measurements, correct_option),
                        kind="expected_correct",
                    )
                )
        elif state in {"ambiguous", "multiple"} and selected_options:
            for option in selected_options:
                overlay_marks.append(
                    build_overlay_mark(
                        measurement=find_measurement_for_option(measurements, option),
                        kind="ambiguous",
                    )
                )

        graded_answer = {
            "questionNumber": question_number,
            "state": state,
            "confidence": round(confidence, 4),
            "selectedOption": selected_option,
            "isCorrect": is_correct,
        }
        if selected_options:
            graded_answer["selectedOptions"] = selected_options

        graded_answers.append(graded_answer)

    return {
        **detection_payload,
        "answers": graded_answers,
        "overlayMarks": [mark for mark in overlay_marks if mark is not None],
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


def encode_preview_jpeg_base64(image: np.ndarray) -> str:
    preview = image
    height, width = preview.shape[:2]
    max_width = 1200
    if width > max_width:
        scaled_height = max(1, int(round(height * (max_width / width))))
        preview = cv2.resize(
            preview,
            (max_width, scaled_height),
            interpolation=cv2.INTER_AREA,
        )

    ok, encoded = cv2.imencode(
        ".jpg",
        preview,
        [cv2.IMWRITE_JPEG_QUALITY, 76],
    )
    if not ok:
        return ""

    return base64.b64encode(encoded.tobytes()).decode("ascii")


def determine_failure_stage(
    *,
    alignment_confidence: float,
    barcode_match: dict[str, Any],
    answer_payload: dict[str, Any],
) -> Optional[str]:
    if alignment_confidence < 0.6:
        return "alignment"
    if float(barcode_match.get("identity_confidence", 0.0) or 0.0) < 0.58:
        return "barcode"
    if int(answer_payload.get("ambiguousCount", 0) or 0) + int(
        answer_payload.get("multipleCount", 0) or 0
    ) > 0:
        return "bubble"
    return None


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


def sanitize_debug_token(raw: str) -> str:
    normalized = "".join(
        character.lower()
        if character.isalnum()
        else "-"
        for character in raw.strip()
    ).strip("-")
    return normalized or "omr-scan"


def save_debug_image(path: Path, image: np.ndarray) -> str:
    suffix = path.suffix.lower()
    params: list[int] = []
    if suffix in {".jpg", ".jpeg"}:
        params = [cv2.IMWRITE_JPEG_QUALITY, 92]

    ok = cv2.imwrite(str(path), image, params)
    if not ok:
        raise ValueError(f"No fue posible guardar el dump debug en {path}.")
    return str(path)

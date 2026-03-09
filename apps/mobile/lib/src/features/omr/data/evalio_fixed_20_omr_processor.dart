import 'dart:io';
import 'dart:math' as math;

import 'package:image/image.dart' as img;

import '../domain/omr_models.dart';
import 'evalio_fixed_20_template.dart';
import 'omr_processor.dart';

class EvalioFixed20OmrConfig {
  const EvalioFixed20OmrConfig({
    this.blankThreshold = 0.14,
    this.multipleThreshold = 0.16,
    this.ambiguousThreshold = 0.18,
    this.minimumGapForSingleSelection = 0.045,
    this.multipleGapThreshold = 0.03,
    this.innerRadiusFactor = 0.58,
    this.outerRingStartFactor = 0.72,
    this.fiducialSearchRadius = 28,
    this.fiducialSearchStep = 2,
    this.minimumFiducialConfidence = 0.45,
  });

  final double blankThreshold;
  final double multipleThreshold;
  final double ambiguousThreshold;
  final double minimumGapForSingleSelection;
  final double multipleGapThreshold;
  final double innerRadiusFactor;
  final double outerRingStartFactor;
  final int fiducialSearchRadius;
  final int fiducialSearchStep;
  final double minimumFiducialConfidence;
}

class EvalioFixed20OmrProcessor implements OmrProcessor {
  const EvalioFixed20OmrProcessor({
    this.template = const EvalioFixed20Template(),
    this.config = const EvalioFixed20OmrConfig(),
  });

  final EvalioFixed20Template template;
  final EvalioFixed20OmrConfig config;

  @override
  Future<OmrProcessingResult> process(OmrProcessRequest request) async {
    if (request.template.totalQuestions != 20) {
      return _buildFailureResult(
        request,
        message:
            'Este lector OMR inicial solo soporta la plantilla fija de 20 preguntas.',
      );
    }

    if (request.template.optionsCount < 4 ||
        request.template.optionsCount > 5) {
      return _buildFailureResult(
        request,
        message:
            'Este lector OMR inicial solo soporta examenes de 4 o 5 opciones.',
      );
    }

    final imageFile = File(request.imagePath);
    if (!await imageFile.exists()) {
      return _buildFailureResult(
        request,
        message: 'La imagen corregida para lectura OMR no existe.',
      );
    }

    final bytes = await imageFile.readAsBytes();
    final decodedImage = img.decodeImage(bytes);
    if (decodedImage == null) {
      return _buildFailureResult(
        request,
        message: 'No fue posible decodificar la imagen para lectura OMR.',
      );
    }

    final normalizedImage = img.copyResize(
      decodedImage,
      width: template.canvasWidth,
      height: template.canvasHeight,
    );

    final aspectConfidence = _calculateAspectConfidence(decodedImage);
    final fiducialObservations = _findFiducials(normalizedImage);
    final alignmentShift = _estimateAlignmentShift(fiducialObservations);
    final fiducialConfidence = _calculateFiducialConfidence(fiducialObservations);
    final documentConfidence = math
        .min(aspectConfidence, math.max(fiducialConfidence, 0.35))
        .toDouble();
    final alignmentConfidence = fiducialConfidence;

    final answers = template
        .buildQuestionLayouts(optionsCount: request.template.optionsCount)
        .map(
          (layout) => _readQuestion(
            normalizedImage,
            layout,
            request.template.optionsCount,
            alignmentShift,
          ),
        )
        .toList(growable: false)
      ..sort(
        (left, right) => left.questionNumber.compareTo(right.questionNumber),
      );

    final averageBubbleConfidence = answers.isEmpty
        ? 0.0
        : answers
                .fold<double>(
                  0,
                  (accumulator, answer) => accumulator + answer.confidence,
                ) /
            answers.length;

    final reviewReasons = <OmrReviewReason>[
      if (documentConfidence < 0.7) OmrReviewReason.weakDocumentConfidence,
      if (alignmentConfidence < 0.7) OmrReviewReason.weakAlignmentConfidence,
      if (answers.any((answer) => answer.state == OmrBubbleState.ambiguous))
        OmrReviewReason.ambiguousBubble,
      if (answers.any((answer) => answer.state == OmrBubbleState.multiple))
        OmrReviewReason.multipleBubbleMarks,
    ];

    return OmrProcessingResult(
      stage: OmrProcessingStage.completed,
      inputImagePath: request.imagePath,
      correctedImagePath: request.imagePath,
      processedAt: DateTime.now(),
      processingVersion: request.processingVersion,
      documentDetection: OmrDocumentDetection(
        detected: fiducialObservations
                .where(
                  (observation) =>
                      observation.confidence >= config.minimumFiducialConfidence,
                )
                .length >=
            3,
        confidence: documentConfidence,
        corners: <OmrPoint>[
          const OmrPoint(x: 0, y: 0),
          OmrPoint(x: template.canvasWidth.toDouble(), y: 0),
          OmrPoint(
            x: template.canvasWidth.toDouble(),
            y: template.canvasHeight.toDouble(),
          ),
          OmrPoint(x: 0, y: template.canvasHeight.toDouble()),
        ],
        areaRatio: 1,
        skewAngleDegrees: 0,
      ),
      metrics: OmrProcessingMetrics(
        documentConfidence: documentConfidence,
        alignmentConfidence: alignmentConfidence,
        identityConfidence: 0,
        averageBubbleConfidence: averageBubbleConfidence,
      ),
      sheetIdentity: null,
      answers: answers,
      requiresManualReview: reviewReasons.isNotEmpty,
      reviewReasons: reviewReasons,
    );
  }

  OmrProcessingResult _buildFailureResult(
    OmrProcessRequest request, {
    required String message,
  }) {
    return OmrProcessingResult(
      stage: OmrProcessingStage.failed,
      inputImagePath: request.imagePath,
      processedAt: DateTime.now(),
      processingVersion: request.processingVersion,
      documentDetection: const OmrDocumentDetection(
        detected: false,
        confidence: 0,
        corners: <OmrPoint>[],
        areaRatio: 0,
        skewAngleDegrees: 0,
      ),
      metrics: const OmrProcessingMetrics(
        documentConfidence: 0,
        alignmentConfidence: 0,
        identityConfidence: 0,
        averageBubbleConfidence: 0,
      ),
      answers: const <OmrBubbleRead>[],
      requiresManualReview: true,
      reviewReasons: const <OmrReviewReason>[
        OmrReviewReason.processorUnavailable,
      ],
      failureMessage: message,
    );
  }

  double _calculateAspectConfidence(img.Image decodedImage) {
    final expectedRatio = template.canvasHeight / template.canvasWidth;
    final actualRatio = decodedImage.height / decodedImage.width;
    final deviation = (actualRatio - expectedRatio).abs() / expectedRatio;
    return (1 - (deviation / 0.12)).clamp(0, 1).toDouble();
  }

  List<_FiducialObservation> _findFiducials(img.Image image) {
    return template.fiducialCenters
        .map((expectedCenter) {
          final sampleHalfSize = (template.fiducialSampleSize / 2).round();
          var bestX = expectedCenter.x.round();
          var bestY = expectedCenter.y.round();
          var bestDarkness = -1.0;

          for (var dx = -config.fiducialSearchRadius;
              dx <= config.fiducialSearchRadius;
              dx += config.fiducialSearchStep) {
            for (var dy = -config.fiducialSearchRadius;
                dy <= config.fiducialSearchRadius;
                dy += config.fiducialSearchStep) {
              final candidateX = expectedCenter.x.round() + dx;
              final candidateY = expectedCenter.y.round() + dy;
              final darkness = _averageSquareDarkness(
                image,
                centerX: candidateX,
                centerY: candidateY,
                halfSize: sampleHalfSize,
              );

              if (darkness > bestDarkness) {
                bestDarkness = darkness;
                bestX = candidateX;
                bestY = candidateY;
              }
            }
          }

          return _FiducialObservation(
            expectedCenter: expectedCenter,
            observedCenter: OmrPoint(
              x: bestX.toDouble(),
              y: bestY.toDouble(),
            ),
            confidence: bestDarkness.clamp(0, 1).toDouble(),
          );
        })
        .toList(growable: false);
  }

  OmrPoint _estimateAlignmentShift(List<_FiducialObservation> observations) {
    final reliableObservations = observations
        .where(
          (observation) =>
              observation.confidence >= config.minimumFiducialConfidence,
        )
        .toList(growable: false);

    if (reliableObservations.isEmpty) {
      return const OmrPoint(x: 0, y: 0);
    }

    final meanDx = reliableObservations.fold<double>(
          0,
          (accumulator, observation) =>
              accumulator +
              (observation.observedCenter.x - observation.expectedCenter.x),
        ) /
        reliableObservations.length;
    final meanDy = reliableObservations.fold<double>(
          0,
          (accumulator, observation) =>
              accumulator +
              (observation.observedCenter.y - observation.expectedCenter.y),
        ) /
        reliableObservations.length;

    return OmrPoint(x: meanDx, y: meanDy);
  }

  double _calculateFiducialConfidence(
    List<_FiducialObservation> observations,
  ) {
    if (observations.isEmpty) {
      return 0;
    }

    final averageDarkness =
        observations.fold<double>(
          0,
          (accumulator, observation) => accumulator + observation.confidence,
        ) /
        observations.length;

    final meanDx = observations.fold<double>(
          0,
          (accumulator, observation) =>
              accumulator +
              (observation.observedCenter.x - observation.expectedCenter.x),
        ) /
        observations.length;
    final meanDy = observations.fold<double>(
          0,
          (accumulator, observation) =>
              accumulator +
              (observation.observedCenter.y - observation.expectedCenter.y),
        ) /
        observations.length;

    final dispersion = observations.fold<double>(0, (accumulator, observation) {
          final delta =
              (observation.observedCenter.x -
                          observation.expectedCenter.x -
                          meanDx)
                      .abs() +
                  (observation.observedCenter.y -
                          observation.expectedCenter.y -
                          meanDy)
                      .abs();

          return accumulator + delta * delta;
        }) /
        observations.length;

    final stability = (1 - (math.sqrt(dispersion) / 18)).clamp(0, 1).toDouble();
    return (averageDarkness * 0.7 + stability * 0.3).clamp(0, 1).toDouble();
  }

  OmrBubbleRead _readQuestion(
    img.Image image,
    EvalioQuestionLayout layout,
    int optionsCount,
    OmrPoint alignmentShift,
  ) {
    final optionScores = layout.bubbles
        .take(optionsCount)
        .map(
          (bubble) => OmrBubbleOptionScore(
            option: bubble.option,
            score: _readBubbleScore(
              image,
              centerX: bubble.center.x + alignmentShift.x,
              centerY: bubble.center.y + alignmentShift.y,
              radius: bubble.radius,
            ),
          ),
        )
        .toList(growable: false)
      ..sort((left, right) => right.score.compareTo(left.score));

    final topScore = optionScores.isNotEmpty ? optionScores.first.score : 0.0;
    final secondScore = optionScores.length > 1 ? optionScores[1].score : 0.0;
    final scoreGap = topScore - secondScore;

    if (topScore < config.blankThreshold) {
      return OmrBubbleRead(
        questionNumber: layout.questionNumber,
        state: OmrBubbleState.blank,
        confidence: ((config.blankThreshold - topScore) / config.blankThreshold)
            .clamp(0, 1)
            .toDouble(),
        optionScores: optionScores,
      );
    }

    if (secondScore >= config.multipleThreshold &&
        scoreGap <= config.multipleGapThreshold) {
      return OmrBubbleRead(
        questionNumber: layout.questionNumber,
        state: OmrBubbleState.multiple,
        confidence: (1 - (scoreGap / config.multipleGapThreshold))
            .clamp(0, 1)
            .toDouble(),
        optionScores: optionScores,
      );
    }

    if (topScore < config.ambiguousThreshold ||
        scoreGap < config.minimumGapForSingleSelection) {
      return OmrBubbleRead(
        questionNumber: layout.questionNumber,
        state: OmrBubbleState.ambiguous,
        confidence: ((scoreGap / config.minimumGapForSingleSelection) * 0.5 +
                (topScore / config.ambiguousThreshold) * 0.5)
            .clamp(0, 1)
            .toDouble(),
        selectedOption: optionScores.first.option,
        optionScores: optionScores,
      );
    }

    final fillConfidence = ((topScore - config.blankThreshold) /
            (1 - config.blankThreshold))
        .clamp(0, 1)
        .toDouble();
    final separationConfidence =
        (scoreGap / 0.22).clamp(0, 1).toDouble();

    return OmrBubbleRead(
      questionNumber: layout.questionNumber,
      state: OmrBubbleState.filled,
      confidence: (fillConfidence * 0.65 + separationConfidence * 0.35)
          .clamp(0, 1)
          .toDouble(),
      selectedOption: optionScores.first.option,
      optionScores: optionScores,
    );
  }

  double _readBubbleScore(
    img.Image image, {
    required double centerX,
    required double centerY,
    required double radius,
  }) {
    final innerRadius = radius * config.innerRadiusFactor;
    final outerRingStartRadius = radius * config.outerRingStartFactor;

    var innerDarkness = 0.0;
    var innerSamples = 0;
    var innerBinaryDarkSamples = 0;
    var ringDarkness = 0.0;
    var ringSamples = 0;

    final minX = math.max(0, (centerX - radius - 1).floor());
    final maxX = math.min(image.width - 1, (centerX + radius + 1).ceil());
    final minY = math.max(0, (centerY - radius - 1).floor());
    final maxY = math.min(image.height - 1, (centerY + radius + 1).ceil());

    for (var y = minY; y <= maxY; y += 1) {
      for (var x = minX; x <= maxX; x += 1) {
        final dx = x - centerX;
        final dy = y - centerY;
        final distance = math.sqrt(dx * dx + dy * dy);

        if (distance > radius) {
          continue;
        }

        final darkness = _pixelDarkness(image, x, y);

        if (distance <= innerRadius) {
          innerDarkness += darkness;
          innerSamples += 1;

          if (darkness >= 0.45) {
            innerBinaryDarkSamples += 1;
          }

          continue;
        }

        if (distance >= outerRingStartRadius) {
          ringDarkness += darkness;
          ringSamples += 1;
        }
      }
    }

    if (innerSamples == 0) {
      return 0;
    }

    final averageInnerDarkness = innerDarkness / innerSamples;
    final binaryDarkRatio = innerBinaryDarkSamples / innerSamples;
    final averageRingDarkness =
        ringSamples == 0 ? 0.0 : ringDarkness / ringSamples;

    return (averageInnerDarkness * 0.75 + binaryDarkRatio * 0.25 -
            averageRingDarkness * 0.2)
        .clamp(0, 1)
        .toDouble();
  }

  double _averageSquareDarkness(
    img.Image image, {
    required int centerX,
    required int centerY,
    required int halfSize,
  }) {
    final minX = math.max(0, centerX - halfSize);
    final maxX = math.min(image.width - 1, centerX + halfSize);
    final minY = math.max(0, centerY - halfSize);
    final maxY = math.min(image.height - 1, centerY + halfSize);

    var accumulatedDarkness = 0.0;
    var samples = 0;

    for (var y = minY; y <= maxY; y += 1) {
      for (var x = minX; x <= maxX; x += 1) {
        accumulatedDarkness += _pixelDarkness(image, x, y);
        samples += 1;
      }
    }

    if (samples == 0) {
      return 0;
    }

    return accumulatedDarkness / samples;
  }

  double _pixelDarkness(img.Image image, int x, int y) {
    final pixel = image.getPixel(x, y);
    final luminance =
        (0.299 * pixel.r + 0.587 * pixel.g + 0.114 * pixel.b) / 255;
    return (1 - luminance).clamp(0, 1).toDouble();
  }
}

class _FiducialObservation {
  const _FiducialObservation({
    required this.expectedCenter,
    required this.observedCenter,
    required this.confidence,
  });

  final OmrPoint expectedCenter;
  final OmrPoint observedCenter;
  final double confidence;
}

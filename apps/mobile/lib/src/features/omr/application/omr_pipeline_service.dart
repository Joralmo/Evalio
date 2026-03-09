import '../data/omr_processor.dart';
import '../domain/omr_models.dart';

class OmrPipelineThresholds {
  const OmrPipelineThresholds({
    this.minimumDocumentConfidence = 0.85,
    this.minimumAlignmentConfidence = 0.85,
    this.minimumIdentityConfidence = 0.95,
    this.minimumAverageBubbleConfidence = 0.8,
    this.requireSheetIdentity = false,
  });

  final double minimumDocumentConfidence;
  final double minimumAlignmentConfidence;
  final double minimumIdentityConfidence;
  final double minimumAverageBubbleConfidence;
  final bool requireSheetIdentity;
}

class OmrPipelineDecision {
  const OmrPipelineDecision({
    required this.result,
    required this.shouldAutoSync,
  });

  final OmrProcessingResult result;
  final bool shouldAutoSync;
}

class OmrPipelineService {
  const OmrPipelineService({
    required this.processor,
    this.thresholds = const OmrPipelineThresholds(),
  });

  final OmrProcessor processor;
  final OmrPipelineThresholds thresholds;

  Future<OmrPipelineDecision> process(OmrProcessRequest request) async {
    final rawResult = await processor.process(request);
    final reviewReasons = _collectReviewReasons(rawResult);

    final normalizedResult = OmrProcessingResult(
      stage: rawResult.stage,
      inputImagePath: rawResult.inputImagePath,
      correctedImagePath: rawResult.correctedImagePath,
      processedAt: rawResult.processedAt,
      processingVersion: rawResult.processingVersion,
      documentDetection: rawResult.documentDetection,
      sheetIdentity: rawResult.sheetIdentity,
      metrics: rawResult.metrics,
      answers: rawResult.answers,
      requiresManualReview: reviewReasons.isNotEmpty,
      reviewReasons: reviewReasons,
      failureMessage: rawResult.failureMessage,
    );

    return OmrPipelineDecision(
      result: normalizedResult,
      shouldAutoSync: reviewReasons.isEmpty,
    );
  }

  List<OmrReviewReason> _collectReviewReasons(OmrProcessingResult result) {
    final reasons = <OmrReviewReason>{...result.reviewReasons};

    if (!result.documentDetection.detected) {
      reasons.add(OmrReviewReason.documentNotDetected);
    }

    if (result.metrics.documentConfidence <
        thresholds.minimumDocumentConfidence) {
      reasons.add(OmrReviewReason.weakDocumentConfidence);
    }

    if (result.metrics.alignmentConfidence <
        thresholds.minimumAlignmentConfidence) {
      reasons.add(OmrReviewReason.weakAlignmentConfidence);
    }

    if (thresholds.requireSheetIdentity &&
        (result.sheetIdentity == null ||
            result.metrics.identityConfidence <
                thresholds.minimumIdentityConfidence)) {
      reasons.add(OmrReviewReason.weakIdentityConfidence);
    }

    if (result.metrics.averageBubbleConfidence <
        thresholds.minimumAverageBubbleConfidence) {
      reasons.add(OmrReviewReason.weakBubbleConfidence);
    }

    if (result.answers.isEmpty) {
      reasons.add(OmrReviewReason.missingAnswers);
    }

    for (final answer in result.answers) {
      if (answer.state == OmrBubbleState.ambiguous) {
        reasons.add(OmrReviewReason.ambiguousBubble);
      }

      if (answer.state == OmrBubbleState.multiple) {
        reasons.add(OmrReviewReason.multipleBubbleMarks);
      }
    }

    return reasons.toList(growable: false);
  }
}

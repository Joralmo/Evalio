enum OmrProcessingStage {
  captured,
  documentDetected,
  perspectiveCorrected,
  identityRead,
  bubblesRead,
  completed,
  failed,
}

enum OmrBubbleState {
  filled,
  blank,
  multiple,
  ambiguous,
}

enum OmrReviewReason {
  documentNotDetected,
  weakDocumentConfidence,
  weakAlignmentConfidence,
  weakIdentityConfidence,
  weakBubbleConfidence,
  ambiguousBubble,
  multipleBubbleMarks,
  missingAnswers,
  processorUnavailable,
}

enum OmrOption { a, b, c, d, e }

extension OmrOptionX on OmrOption {
  String get value {
    switch (this) {
      case OmrOption.a:
        return 'A';
      case OmrOption.b:
        return 'B';
      case OmrOption.c:
        return 'C';
      case OmrOption.d:
        return 'D';
      case OmrOption.e:
        return 'E';
    }
  }
}

class OmrPoint {
  const OmrPoint({required this.x, required this.y});

  final double x;
  final double y;
}

class OmrDocumentDetection {
  const OmrDocumentDetection({
    required this.detected,
    required this.confidence,
    required this.corners,
    required this.areaRatio,
    required this.skewAngleDegrees,
  });

  final bool detected;
  final double confidence;
  final List<OmrPoint> corners;
  final double areaRatio;
  final double skewAngleDegrees;
}

class OmrSheetIdentity {
  const OmrSheetIdentity({
    required this.uniquePrintCode,
    required this.confidence,
  });

  final String? uniquePrintCode;
  final double confidence;
}

class OmrBubbleRead {
  const OmrBubbleRead({
    required this.questionNumber,
    required this.state,
    required this.confidence,
    this.optionScores = const <OmrBubbleOptionScore>[],
    this.selectedOption,
  });

  final int questionNumber;
  final OmrBubbleState state;
  final double confidence;
  final List<OmrBubbleOptionScore> optionScores;
  final OmrOption? selectedOption;
}

class OmrBubbleOptionScore {
  const OmrBubbleOptionScore({
    required this.option,
    required this.score,
  });

  final OmrOption option;
  final double score;
}

class OmrProcessingMetrics {
  const OmrProcessingMetrics({
    required this.documentConfidence,
    required this.alignmentConfidence,
    required this.identityConfidence,
    required this.averageBubbleConfidence,
  });

  final double documentConfidence;
  final double alignmentConfidence;
  final double identityConfidence;
  final double averageBubbleConfidence;
}

class OmrProcessingResult {
  const OmrProcessingResult({
    required this.stage,
    required this.inputImagePath,
    required this.processedAt,
    required this.processingVersion,
    required this.documentDetection,
    required this.metrics,
    required this.answers,
    required this.requiresManualReview,
    required this.reviewReasons,
    this.correctedImagePath,
    this.sheetIdentity,
    this.failureMessage,
  });

  final OmrProcessingStage stage;
  final String inputImagePath;
  final String? correctedImagePath;
  final DateTime processedAt;
  final String processingVersion;
  final OmrDocumentDetection documentDetection;
  final OmrSheetIdentity? sheetIdentity;
  final OmrProcessingMetrics metrics;
  final List<OmrBubbleRead> answers;
  final bool requiresManualReview;
  final List<OmrReviewReason> reviewReasons;
  final String? failureMessage;
}

import '../domain/omr_models.dart';
import 'omr_processor.dart';

class StubOmrProcessor implements OmrProcessor {
  const StubOmrProcessor();

  @override
  Future<OmrProcessingResult> process(OmrProcessRequest request) async {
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
      failureMessage:
          'OMR nativo aun no configurado. Esta clase es un placeholder del pipeline.',
    );
  }
}

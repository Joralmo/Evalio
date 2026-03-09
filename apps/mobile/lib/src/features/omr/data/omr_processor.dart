import '../domain/omr_models.dart';

class OmrTemplateSpec {
  const OmrTemplateSpec({
    required this.totalQuestions,
    required this.optionsCount,
    required this.layoutVersion,
    required this.expectedAspectRatio,
  });

  final int totalQuestions;
  final int optionsCount;
  final String layoutVersion;
  final double expectedAspectRatio;
}

class OmrProcessRequest {
  const OmrProcessRequest({
    required this.examId,
    required this.imagePath,
    required this.template,
    required this.processingVersion,
  });

  final String examId;
  final String imagePath;
  final OmrTemplateSpec template;
  final String processingVersion;
}

abstract class OmrProcessor {
  Future<OmrProcessingResult> process(OmrProcessRequest request);
}

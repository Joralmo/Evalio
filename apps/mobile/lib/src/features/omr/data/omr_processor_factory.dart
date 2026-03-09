import 'evalio_fixed_20_omr_processor.dart';
import 'omr_processor.dart';
import 'stub_omr_processor.dart';

OmrProcessor createEvalioOmrProcessor(OmrTemplateSpec template) {
  if (template.totalQuestions == 20 && template.optionsCount >= 4) {
    return const EvalioFixed20OmrProcessor();
  }

  return const StubOmrProcessor();
}

import 'dart:convert';
import 'dart:developer' as developer;
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';

import '../../../core/http/api_client.dart';
import '../../exams/domain/exam_models.dart';
import '../domain/local_scan_record.dart';

class OmrAnalysisRepository {
  const OmrAnalysisRepository({required this.apiClient});

  final ApiClient apiClient;

  Future<LocalOmrResult> analyzeScan({
    required String token,
    required MobileExam exam,
    required String imagePath,
    required bool isNormalized,
    MobileExamAnswerKey? answerKey,
    required List<MobileExamSheet> examSheets,
  }) async {
    final effectiveIsNormalized = apiClient.config.forceRawOmrAnalysis
        ? false
        : isNormalized;
    final requestSummary =
        'Enviando analisis OMR '
        'forceRawOmrAnalysis=${apiClient.config.forceRawOmrAnalysis} '
        'isNormalizedOriginal=$isNormalized '
        'isNormalizedEfectivo=$effectiveIsNormalized '
        'imagePath=$imagePath';
    developer.log(requestSummary, name: 'Evalio.OMR');
    debugPrint('[Evalio.OMR] $requestSummary');

    final payload = await apiClient.postMultipart(
      '${apiClient.config.omrServiceBaseUrl}/api/omr/analyze',
      fields: <String, String>{
        'examId': exam.id,
        'totalQuestions': '${exam.totalQuestions}',
        'optionsCount': '${exam.optionsCount}',
        'templateType': exam.templateType,
        'isNormalized': effectiveIsNormalized ? 'true' : 'false',
        'sessionConfig': jsonEncode(
          exam.sessionConfig ?? const <String, dynamic>{},
        ),
        'answerKey': jsonEncode(
          answerKey?.answers
                  .map(
                    (entry) => <String, dynamic>{
                      'questionNumber': entry.questionNumber,
                      'correctOption': entry.correctOption,
                      'scoreWeight': entry.scoreWeight,
                    },
                  )
                  .toList() ??
              const <Map<String, dynamic>>[],
        ),
        'examSheets': jsonEncode(
          examSheets
              .map(
                (sheet) => <String, dynamic>{
                  'id': sheet.id,
                  'uniquePrintCode': sheet.uniquePrintCode,
                  'student': <String, dynamic>{
                    'id': sheet.student.id,
                    'studentCode': sheet.student.studentCode,
                    'firstName': sheet.student.firstName,
                    'lastName': sheet.student.lastName,
                  },
                },
              )
              .toList(),
        ),
      },
      file: File(imagePath),
      fileField: 'image',
      token: token,
    );

    final data = payload['data'];
    if (data is! Map<String, dynamic>) {
      throw ApiClientException(
        'No pudimos interpretar el resultado de esta revisión.',
        statusCode: 500,
        payload: payload,
      );
    }

    final stageConfidences = data['stageConfidences'];
    final debug = data['debug'];
    final omrSummary =
        'Resultado OMR recibido '
        'detectorMode=${data['detectorMode']} '
        'failureStage=${data['failureStage']} '
        'detected=${data['detectedCount']} '
        'blank=${data['blankCount']} '
        'ambiguous=${data['ambiguousCount']} '
        'multiple=${data['multipleCount']} '
        'isNormalizedOriginal=$isNormalized '
        'isNormalizedEfectivo=$effectiveIsNormalized '
        'reviewReasons=${data['reviewReasons']} '
        'stageConfidences=$stageConfidences '
        'debug=$debug';
    developer.log(omrSummary, name: 'Evalio.OMR');
    debugPrint('[Evalio.OMR] $omrSummary');

    final previewBase64 = data['normalizedPreviewJpegBase64'] as String?;
    if (previewBase64 != null && previewBase64.isNotEmpty) {
      final previewPath = await _persistNormalizedPreview(
        base64Image: previewBase64,
        examId: exam.id,
      );
      if (previewPath != null) {
        data['normalizedPreviewPath'] = previewPath;
      }
      data.remove('normalizedPreviewJpegBase64');
    }

    return LocalOmrResult.fromJson(data);
  }

  Future<String?> _persistNormalizedPreview({
    required String base64Image,
    required String examId,
  }) async {
    try {
      final bytes = base64Decode(base64Image);
      if (bytes.isEmpty) {
        return null;
      }

      final baseDirectory = await getTemporaryDirectory();
      final previewsDirectory = Directory(
        '${baseDirectory.path}/evalio-omr-previews',
      );
      if (!await previewsDirectory.exists()) {
        await previewsDirectory.create(recursive: true);
      }

      final normalizedExamId = examId.replaceAll(RegExp(r'[^a-zA-Z0-9]+'), '-');
      final previewPath =
          '${previewsDirectory.path}/${normalizedExamId.toLowerCase()}-${DateTime.now().microsecondsSinceEpoch}.jpg';
      final previewFile = File(previewPath);
      await previewFile.writeAsBytes(bytes, flush: true);
      return previewFile.path;
    } catch (_) {
      return null;
    }
  }
}

import 'dart:convert';
import 'dart:io';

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
    MobileExamAnswerKey? answerKey,
    required List<MobileExamSheet> examSheets,
  }) async {
    final payload = await apiClient.postMultipart(
      '${apiClient.config.omrServiceBaseUrl}/api/omr/analyze',
      fields: <String, String>{
        'examId': exam.id,
        'totalQuestions': '${exam.totalQuestions}',
        'optionsCount': '${exam.optionsCount}',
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
        'La respuesta del servicio OMR no tiene el formato esperado.',
        statusCode: 500,
        payload: payload,
      );
    }

    return LocalOmrResult.fromJson(data);
  }
}

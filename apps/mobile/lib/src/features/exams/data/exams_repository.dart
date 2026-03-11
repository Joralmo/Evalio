import '../../../core/http/api_client.dart';
import '../domain/exam_models.dart';

class ExamsRepository {
  const ExamsRepository({required this.apiClient});

  final ApiClient apiClient;

  Future<List<MobileExam>> listExams(String token) async {
    final payload = await apiClient.getJson('/exams', token: token);
    final rawExams = payload['data'];

    if (rawExams is! List) {
      throw ApiClientException(
        'La respuesta de exámenes no es válida.',
        statusCode: 500,
        payload: payload,
      );
    }

    return rawExams
        .whereType<Map<String, dynamic>>()
        .map(MobileExam.fromJson)
        .toList();
  }

  Future<MobileExamAnswerKey?> getAnswerKey(
    String token,
    String examId,
  ) async {
    try {
      final payload = await apiClient.getJson('/exams/$examId/answer-key', token: token);
      final rawData = payload['data'];

      if (rawData is! Map<String, dynamic>) {
        throw ApiClientException(
          'La respuesta de respuestas correctas no es válida.',
          statusCode: 500,
          payload: payload,
        );
      }

      return MobileExamAnswerKey.fromJson(rawData);
    } on ApiClientException catch (error) {
      if (error.statusCode == 404) {
        return null;
      }

      rethrow;
    }
  }

  Future<List<MobileExamSheet>> listSheets(String token, String examId) async {
    final payload = await apiClient.getJson('/exams/$examId/sheets', token: token);
    final rawSheets = payload['data'];

    if (rawSheets is! List) {
      throw ApiClientException(
        'La respuesta de hojas del examen no es válida.',
        statusCode: 500,
        payload: payload,
      );
    }

    return rawSheets
        .whereType<Map<String, dynamic>>()
        .map(MobileExamSheet.fromJson)
        .toList();
  }
}

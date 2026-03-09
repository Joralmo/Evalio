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
}

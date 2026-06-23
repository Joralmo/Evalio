import 'dart:io';

import '../../../core/http/api_client.dart';
import '../domain/local_scan_record.dart';

class UploadedScanReceipt {
  const UploadedScanReceipt({required this.id, required this.status});

  final String id;
  final LocalScanStatus status;
}

class ScansUploadRepository {
  const ScansUploadRepository({required this.apiClient});

  final ApiClient apiClient;

  Future<UploadedScanReceipt> uploadScan(
    LocalScanRecord scan, {
    required String token,
  }) async {
    final recognizedExamSheetId = scan.localOmrResult?.recognizedExamSheetId;
    final payload = await apiClient.postMultipart(
      '/scans',
      fields: <String, String>{
        'examId': scan.examId,
        'clientScanId': scan.id,
        'capturedAt': scan.createdAt,
        if (recognizedExamSheetId != null && recognizedExamSheetId.isNotEmpty)
          'examSheetId': recognizedExamSheetId,
        'deviceInfo':
            'captureMethod=${scan.captureMethod.value};normalized=${scan.isNormalized}',
      },
      file: File(scan.imagePath),
      fileField: 'image',
      token: token,
    );

    final data = payload['data'];
    if (data is! Map<String, dynamic>) {
      throw ApiClientException(
        'La respuesta del envío no es válida.',
        statusCode: 500,
        payload: payload,
      );
    }

    final remoteScanId = data['id'] as String?;
    if (remoteScanId == null || remoteScanId.isEmpty) {
      throw ApiClientException(
        'No recibimos el identificador de la captura.',
        statusCode: 500,
        payload: payload,
      );
    }

    final remoteStatus = LocalScanStatusX.fromValue(
      data['status'] as String? ?? 'uploaded',
    );

    return UploadedScanReceipt(id: remoteScanId, status: remoteStatus);
  }

  Future<UploadedScanReceipt> submitAutomaticReview(
    String remoteScanId, {
    required LocalScanRecord scan,
    required String token,
  }) async {
    final result = scan.localOmrResult;
    if (result == null) {
      throw ApiClientException(
        'Esta hoja todavía no está lista para guardarse.',
        statusCode: 400,
      );
    }

    final payload = await apiClient.postJson(
      '/scans/$remoteScanId/review',
      body: <String, dynamic>{
        if (result.recognizedExamSheetId != null &&
            result.recognizedExamSheetId!.isNotEmpty)
          'examSheetId': result.recognizedExamSheetId,
        'reviewedAt': DateTime.now().toUtc().toIso8601String(),
        'notes': result.hasManualOverrides
            ? 'Se ajustaron respuestas manualmente desde el teléfono antes de guardar.'
            : 'Resultados preparados automáticamente antes de guardar.',
        'answers': result.answers
            .map(
              (answer) => <String, dynamic>{
                'questionNumber': answer.questionNumber,
                if (answer.state == 'filled' &&
                    answer.selectedOption != null &&
                    answer.selectedOption!.isNotEmpty)
                  'markedOption': answer.selectedOption,
                'status': _mapAnswerStatus(answer.state),
                'confidence': _sanitizeConfidence(answer.confidence),
              },
            )
            .toList(),
      },
      token: token,
    );

    final data = payload['data'];
    if (data is! Map<String, dynamic>) {
      throw ApiClientException(
        'No pudimos confirmar el resultado guardado.',
        statusCode: 500,
        payload: payload,
      );
    }

    final updatedStatus = LocalScanStatusX.fromValue(
      data['status'] as String? ?? 'reviewed',
    );

    return UploadedScanReceipt(id: remoteScanId, status: updatedStatus);
  }

  String _mapAnswerStatus(String state) {
    switch (state) {
      case 'filled':
        return 'DETECTED';
      case 'multiple':
        return 'MULTIPLE';
      case 'ambiguous':
        return 'AMBIGUOUS';
      case 'blank':
      default:
        return 'BLANK';
    }
  }

  double _sanitizeConfidence(double confidence) {
    if (!confidence.isFinite || confidence.isNaN) {
      return 0;
    }

    final normalized = confidence < 0 ? 0 : confidence;
    return double.parse(normalized.toStringAsFixed(2));
  }
}

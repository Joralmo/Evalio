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
    final payload = await apiClient.postMultipart(
      '/scans',
      fields: <String, String>{
        'examId': scan.examId,
        'clientScanId': scan.id,
        'capturedAt': scan.createdAt,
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
}

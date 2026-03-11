import 'local_scan_record.dart';

enum CapturedScanMethod { manualCamera, assistedDocumentScanner }

extension CapturedScanMethodX on CapturedScanMethod {
  String get value {
    switch (this) {
      case CapturedScanMethod.manualCamera:
        return 'manual_camera';
      case CapturedScanMethod.assistedDocumentScanner:
        return 'assisted_document_scanner';
    }
  }

  String get label {
    switch (this) {
      case CapturedScanMethod.manualCamera:
        return 'Captura manual';
      case CapturedScanMethod.assistedDocumentScanner:
        return 'Escáner asistido';
    }
  }

  static CapturedScanMethod fromValue(String value) {
    switch (value) {
      case 'assisted_document_scanner':
        return CapturedScanMethod.assistedDocumentScanner;
      default:
        return CapturedScanMethod.manualCamera;
    }
  }
}

class CapturedScanDraft {
  const CapturedScanDraft({
    required this.examId,
    required this.examTitle,
    required this.imagePath,
    required this.capturedAt,
    required this.captureMethod,
    required this.isNormalized,
    this.localOmrResult,
  });

  final String examId;
  final String examTitle;
  final String imagePath;
  final DateTime capturedAt;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
  final LocalOmrResult? localOmrResult;

  CapturedScanDraft copyWith({
    String? examId,
    String? examTitle,
    String? imagePath,
    DateTime? capturedAt,
    CapturedScanMethod? captureMethod,
    bool? isNormalized,
    LocalOmrResult? localOmrResult,
    bool clearLocalOmrResult = false,
  }) {
    return CapturedScanDraft(
      examId: examId ?? this.examId,
      examTitle: examTitle ?? this.examTitle,
      imagePath: imagePath ?? this.imagePath,
      capturedAt: capturedAt ?? this.capturedAt,
      captureMethod: captureMethod ?? this.captureMethod,
      isNormalized: isNormalized ?? this.isNormalized,
      localOmrResult: clearLocalOmrResult
          ? null
          : (localOmrResult ?? this.localOmrResult),
    );
  }
}

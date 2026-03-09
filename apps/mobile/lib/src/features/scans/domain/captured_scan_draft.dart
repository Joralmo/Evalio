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
  });

  final String examId;
  final String examTitle;
  final String imagePath;
  final DateTime capturedAt;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
}

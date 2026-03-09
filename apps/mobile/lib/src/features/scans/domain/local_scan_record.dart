enum LocalScanStatus {
  pending,
  uploaded,
  processing,
  needsReview,
  reviewed,
  graded,
  failed,
}

extension LocalScanStatusX on LocalScanStatus {
  String get value {
    switch (this) {
      case LocalScanStatus.pending:
        return 'pending';
      case LocalScanStatus.uploaded:
        return 'uploaded';
      case LocalScanStatus.processing:
        return 'processing';
      case LocalScanStatus.needsReview:
        return 'needs_review';
      case LocalScanStatus.reviewed:
        return 'reviewed';
      case LocalScanStatus.graded:
        return 'graded';
      case LocalScanStatus.failed:
        return 'failed';
    }
  }

  String get label {
    switch (this) {
      case LocalScanStatus.pending:
        return 'Pendiente';
      case LocalScanStatus.uploaded:
        return 'Subido';
      case LocalScanStatus.processing:
        return 'Procesando';
      case LocalScanStatus.needsReview:
        return 'Necesita revisión';
      case LocalScanStatus.reviewed:
        return 'Revisado';
      case LocalScanStatus.graded:
        return 'Calificado';
      case LocalScanStatus.failed:
        return 'Fallido';
    }
  }

  static LocalScanStatus fromValue(String value) {
    switch (value.toLowerCase()) {
      case 'uploaded':
      case 'received':
      case 'synced':
        return LocalScanStatus.uploaded;
      case 'processing':
      case 'parsed':
        return LocalScanStatus.processing;
      case 'needs_review':
        return LocalScanStatus.needsReview;
      case 'reviewed':
        return LocalScanStatus.reviewed;
      case 'graded':
      case 'accepted':
        return LocalScanStatus.graded;
      case 'failed':
      case 'rejected':
        return LocalScanStatus.failed;
      case 'syncing':
      default:
        return LocalScanStatus.pending;
    }
  }
}

enum LocalScanCaptureMethod { manualCamera, assistedDocumentScanner }

extension LocalScanCaptureMethodX on LocalScanCaptureMethod {
  String get value {
    switch (this) {
      case LocalScanCaptureMethod.manualCamera:
        return 'manual_camera';
      case LocalScanCaptureMethod.assistedDocumentScanner:
        return 'assisted_document_scanner';
    }
  }

  String get label {
    switch (this) {
      case LocalScanCaptureMethod.manualCamera:
        return 'Captura manual';
      case LocalScanCaptureMethod.assistedDocumentScanner:
        return 'Escáner asistido';
    }
  }

  static LocalScanCaptureMethod fromValue(String value) {
    switch (value) {
      case 'assisted_document_scanner':
        return LocalScanCaptureMethod.assistedDocumentScanner;
      default:
        return LocalScanCaptureMethod.manualCamera;
    }
  }
}

class LocalScanRecord {
  const LocalScanRecord({
    required this.id,
    required this.examId,
    required this.examTitle,
    required this.imagePath,
    required this.fileName,
    required this.imageSizeBytes,
    required this.createdAt,
    required this.updatedAt,
    required this.status,
    required this.attemptCount,
    required this.captureMethod,
    required this.isNormalized,
    this.remoteScanId,
    this.syncedAt,
    this.lastError,
  });

  factory LocalScanRecord.fromJson(Map<String, dynamic> json) {
    return LocalScanRecord(
      id: json['id'] as String? ?? '',
      examId: json['examId'] as String? ?? '',
      examTitle: json['examTitle'] as String? ?? '',
      imagePath: json['imagePath'] as String? ?? '',
      fileName: json['fileName'] as String? ?? '',
      imageSizeBytes: json['imageSizeBytes'] as int? ?? 0,
      createdAt: json['createdAt'] as String? ?? '',
      updatedAt: json['updatedAt'] as String? ?? '',
      status: LocalScanStatusX.fromValue(
        json['status'] as String? ?? LocalScanStatus.pending.value,
      ),
      attemptCount: json['attemptCount'] as int? ?? 0,
      captureMethod: LocalScanCaptureMethodX.fromValue(
        json['captureMethod'] as String? ??
            LocalScanCaptureMethod.manualCamera.value,
      ),
      isNormalized: json['isNormalized'] as bool? ?? false,
      remoteScanId: json['remoteScanId'] as String?,
      syncedAt: json['syncedAt'] as String?,
      lastError: json['lastError'] as String?,
    );
  }

  final String id;
  final String examId;
  final String examTitle;
  final String imagePath;
  final String fileName;
  final int imageSizeBytes;
  final String createdAt;
  final String updatedAt;
  final LocalScanStatus status;
  final int attemptCount;
  final LocalScanCaptureMethod captureMethod;
  final bool isNormalized;
  final String? remoteScanId;
  final String? syncedAt;
  final String? lastError;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'id': id,
      'examId': examId,
      'examTitle': examTitle,
      'imagePath': imagePath,
      'fileName': fileName,
      'imageSizeBytes': imageSizeBytes,
      'createdAt': createdAt,
      'updatedAt': updatedAt,
      'status': status.value,
      'attemptCount': attemptCount,
      'captureMethod': captureMethod.value,
      'isNormalized': isNormalized,
      'remoteScanId': remoteScanId,
      'syncedAt': syncedAt,
      'lastError': lastError,
    };
  }

  LocalScanRecord copyWith({
    String? id,
    String? examId,
    String? examTitle,
    String? imagePath,
    String? fileName,
    int? imageSizeBytes,
    String? createdAt,
    String? updatedAt,
    LocalScanStatus? status,
    int? attemptCount,
    LocalScanCaptureMethod? captureMethod,
    bool? isNormalized,
    String? remoteScanId,
    String? syncedAt,
    String? lastError,
    bool clearRemoteScanId = false,
    bool clearSyncedAt = false,
    bool clearLastError = false,
  }) {
    return LocalScanRecord(
      id: id ?? this.id,
      examId: examId ?? this.examId,
      examTitle: examTitle ?? this.examTitle,
      imagePath: imagePath ?? this.imagePath,
      fileName: fileName ?? this.fileName,
      imageSizeBytes: imageSizeBytes ?? this.imageSizeBytes,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      status: status ?? this.status,
      attemptCount: attemptCount ?? this.attemptCount,
      captureMethod: captureMethod ?? this.captureMethod,
      isNormalized: isNormalized ?? this.isNormalized,
      remoteScanId: clearRemoteScanId
          ? null
          : (remoteScanId ?? this.remoteScanId),
      syncedAt: clearSyncedAt ? null : (syncedAt ?? this.syncedAt),
      lastError: clearLastError ? null : (lastError ?? this.lastError),
    );
  }
}

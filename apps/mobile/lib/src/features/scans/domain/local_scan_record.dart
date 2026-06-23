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
        return 'Guardado';
      case LocalScanStatus.processing:
        return 'En revisión';
      case LocalScanStatus.needsReview:
        return 'Por revisar';
      case LocalScanStatus.reviewed:
        return 'Listo';
      case LocalScanStatus.graded:
        return 'Calificado';
      case LocalScanStatus.failed:
        return 'No se pudo guardar';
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
        return 'Cámara guiada';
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
    this.localOmrResult,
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
      localOmrResult: json['localOmrResult'] is Map<String, dynamic>
          ? LocalOmrResult.fromJson(
              json['localOmrResult'] as Map<String, dynamic>,
            )
          : null,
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
  final LocalOmrResult? localOmrResult;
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
      'localOmrResult': localOmrResult?.toJson(),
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
    LocalOmrResult? localOmrResult,
    String? remoteScanId,
    String? syncedAt,
    String? lastError,
    bool clearRemoteScanId = false,
    bool clearSyncedAt = false,
    bool clearLastError = false,
    bool clearLocalOmrResult = false,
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
      localOmrResult: clearLocalOmrResult
          ? null
          : (localOmrResult ?? this.localOmrResult),
      remoteScanId: clearRemoteScanId
          ? null
          : (remoteScanId ?? this.remoteScanId),
      syncedAt: clearSyncedAt ? null : (syncedAt ?? this.syncedAt),
      lastError: clearLastError ? null : (lastError ?? this.lastError),
    );
  }
}

class LocalOmrResult {
  const LocalOmrResult({
    required this.totalQuestions,
    required this.processingVersion,
    required this.processedAt,
    required this.detectedCount,
    required this.blankCount,
    required this.ambiguousCount,
    required this.multipleCount,
    required this.requiresManualReview,
    required this.isReliableForGrading,
    required this.reviewReasons,
    required this.answers,
    required this.overlayMarks,
    required this.identityConfidence,
    this.score,
    this.maxScore,
    this.correctCount,
    this.incorrectCount,
    this.recognizedSheetCode,
    this.recognizedExamSheetId,
    this.recognizedStudentCode,
    this.recognizedStudentName,
    this.normalizedPreviewPath,
    this.failureMessage,
    this.manuallyEditedQuestions = const <int>[],
  });

  factory LocalOmrResult.fromJson(Map<String, dynamic> json) {
    final rawAnswers = json['answers'];
    final rawReviewReasons = json['reviewReasons'];

    return LocalOmrResult(
      processingVersion: json['processingVersion'] as String? ?? '',
      totalQuestions: json['totalQuestions'] as int? ?? 0,
      processedAt: json['processedAt'] as String? ?? '',
      detectedCount: json['detectedCount'] as int? ?? 0,
      blankCount: json['blankCount'] as int? ?? 0,
      ambiguousCount: json['ambiguousCount'] as int? ?? 0,
      multipleCount: json['multipleCount'] as int? ?? 0,
      requiresManualReview: json['requiresManualReview'] as bool? ?? false,
      isReliableForGrading: json['isReliableForGrading'] as bool? ?? false,
      reviewReasons: rawReviewReasons is List
          ? rawReviewReasons.whereType<String>().toList()
          : const <String>[],
      answers: rawAnswers is List
          ? rawAnswers
                .whereType<Map<String, dynamic>>()
                .map(LocalOmrAnswer.fromJson)
                .toList()
          : const <LocalOmrAnswer>[],
      overlayMarks: json['overlayMarks'] is List
          ? (json['overlayMarks'] as List)
                .whereType<Map<String, dynamic>>()
                .map(LocalOmrOverlayMark.fromJson)
                .toList()
          : const <LocalOmrOverlayMark>[],
      score: (json['score'] as num?)?.toDouble(),
      maxScore: (json['maxScore'] as num?)?.toDouble(),
      correctCount: json['correctCount'] as int?,
      incorrectCount: json['incorrectCount'] as int?,
      identityConfidence: (json['identityConfidence'] as num?)?.toDouble() ?? 0,
      recognizedSheetCode: json['recognizedSheetCode'] as String?,
      recognizedExamSheetId: json['recognizedExamSheetId'] as String?,
      recognizedStudentCode: json['recognizedStudentCode'] as String?,
      recognizedStudentName: json['recognizedStudentName'] as String?,
      normalizedPreviewPath: json['normalizedPreviewPath'] as String?,
      failureMessage: json['failureMessage'] as String?,
      manuallyEditedQuestions: json['manuallyEditedQuestions'] is List
          ? (json['manuallyEditedQuestions'] as List)
                .whereType<num>()
                .map((value) => value.toInt())
                .where((value) => value > 0)
                .toList()
          : const <int>[],
    );
  }

  final int totalQuestions;
  final String processingVersion;
  final String processedAt;
  final int detectedCount;
  final int blankCount;
  final int ambiguousCount;
  final int multipleCount;
  final bool requiresManualReview;
  final bool isReliableForGrading;
  final List<String> reviewReasons;
  final List<LocalOmrAnswer> answers;
  final List<LocalOmrOverlayMark> overlayMarks;
  final double? score;
  final double? maxScore;
  final int? correctCount;
  final int? incorrectCount;
  final double identityConfidence;
  final String? recognizedSheetCode;
  final String? recognizedExamSheetId;
  final String? recognizedStudentCode;
  final String? recognizedStudentName;
  final String? normalizedPreviewPath;
  final String? failureMessage;
  final List<int> manuallyEditedQuestions;

  int get manualOverrideCount => manuallyEditedQuestions.length;

  bool get hasManualOverrides => manuallyEditedQuestions.isNotEmpty;

  LocalOmrResult copyWith({
    int? totalQuestions,
    String? processingVersion,
    String? processedAt,
    int? detectedCount,
    int? blankCount,
    int? ambiguousCount,
    int? multipleCount,
    bool? requiresManualReview,
    bool? isReliableForGrading,
    List<String>? reviewReasons,
    List<LocalOmrAnswer>? answers,
    List<LocalOmrOverlayMark>? overlayMarks,
    double? score,
    bool clearScore = false,
    double? maxScore,
    bool clearMaxScore = false,
    int? correctCount,
    bool clearCorrectCount = false,
    int? incorrectCount,
    bool clearIncorrectCount = false,
    double? identityConfidence,
    String? recognizedSheetCode,
    bool clearRecognizedSheetCode = false,
    String? recognizedExamSheetId,
    bool clearRecognizedExamSheetId = false,
    String? recognizedStudentCode,
    bool clearRecognizedStudentCode = false,
    String? recognizedStudentName,
    bool clearRecognizedStudentName = false,
    String? normalizedPreviewPath,
    bool clearNormalizedPreviewPath = false,
    String? failureMessage,
    bool clearFailureMessage = false,
    List<int>? manuallyEditedQuestions,
  }) {
    return LocalOmrResult(
      totalQuestions: totalQuestions ?? this.totalQuestions,
      processingVersion: processingVersion ?? this.processingVersion,
      processedAt: processedAt ?? this.processedAt,
      detectedCount: detectedCount ?? this.detectedCount,
      blankCount: blankCount ?? this.blankCount,
      ambiguousCount: ambiguousCount ?? this.ambiguousCount,
      multipleCount: multipleCount ?? this.multipleCount,
      requiresManualReview: requiresManualReview ?? this.requiresManualReview,
      isReliableForGrading: isReliableForGrading ?? this.isReliableForGrading,
      reviewReasons: reviewReasons ?? this.reviewReasons,
      answers: answers ?? this.answers,
      overlayMarks: overlayMarks ?? this.overlayMarks,
      score: clearScore ? null : (score ?? this.score),
      maxScore: clearMaxScore ? null : (maxScore ?? this.maxScore),
      correctCount: clearCorrectCount
          ? null
          : (correctCount ?? this.correctCount),
      incorrectCount: clearIncorrectCount
          ? null
          : (incorrectCount ?? this.incorrectCount),
      identityConfidence: identityConfidence ?? this.identityConfidence,
      recognizedSheetCode: clearRecognizedSheetCode
          ? null
          : (recognizedSheetCode ?? this.recognizedSheetCode),
      recognizedExamSheetId: clearRecognizedExamSheetId
          ? null
          : (recognizedExamSheetId ?? this.recognizedExamSheetId),
      recognizedStudentCode: clearRecognizedStudentCode
          ? null
          : (recognizedStudentCode ?? this.recognizedStudentCode),
      recognizedStudentName: clearRecognizedStudentName
          ? null
          : (recognizedStudentName ?? this.recognizedStudentName),
      normalizedPreviewPath: clearNormalizedPreviewPath
          ? null
          : (normalizedPreviewPath ?? this.normalizedPreviewPath),
      failureMessage: clearFailureMessage
          ? null
          : (failureMessage ?? this.failureMessage),
      manuallyEditedQuestions:
          manuallyEditedQuestions ?? this.manuallyEditedQuestions,
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'processingVersion': processingVersion,
      'totalQuestions': totalQuestions,
      'processedAt': processedAt,
      'detectedCount': detectedCount,
      'blankCount': blankCount,
      'ambiguousCount': ambiguousCount,
      'multipleCount': multipleCount,
      'requiresManualReview': requiresManualReview,
      'isReliableForGrading': isReliableForGrading,
      'reviewReasons': reviewReasons,
      'answers': answers.map((answer) => answer.toJson()).toList(),
      'overlayMarks': overlayMarks.map((mark) => mark.toJson()).toList(),
      'score': score,
      'maxScore': maxScore,
      'correctCount': correctCount,
      'incorrectCount': incorrectCount,
      'identityConfidence': identityConfidence,
      'recognizedSheetCode': recognizedSheetCode,
      'recognizedExamSheetId': recognizedExamSheetId,
      'recognizedStudentCode': recognizedStudentCode,
      'recognizedStudentName': recognizedStudentName,
      'normalizedPreviewPath': normalizedPreviewPath,
      'failureMessage': failureMessage,
      'manuallyEditedQuestions': manuallyEditedQuestions,
    };
  }
}

class LocalOmrOverlayMark {
  const LocalOmrOverlayMark({
    required this.questionNumber,
    required this.option,
    required this.kind,
    required this.x,
    required this.y,
    required this.radius,
  });

  factory LocalOmrOverlayMark.fromJson(Map<String, dynamic> json) {
    return LocalOmrOverlayMark(
      questionNumber: json['questionNumber'] as int? ?? 0,
      option: json['option'] as String? ?? '',
      kind: json['kind'] as String? ?? 'detected',
      x: (json['x'] as num?)?.toDouble() ?? 0,
      y: (json['y'] as num?)?.toDouble() ?? 0,
      radius: (json['radius'] as num?)?.toDouble() ?? 0,
    );
  }

  final int questionNumber;
  final String option;
  final String kind;
  final double x;
  final double y;
  final double radius;

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'questionNumber': questionNumber,
      'option': option,
      'kind': kind,
      'x': x,
      'y': y,
      'radius': radius,
    };
  }
}

class LocalOmrAnswer {
  const LocalOmrAnswer({
    required this.questionNumber,
    required this.state,
    required this.confidence,
    this.selectedOption,
    this.isCorrect,
  });

  factory LocalOmrAnswer.fromJson(Map<String, dynamic> json) {
    return LocalOmrAnswer(
      questionNumber: json['questionNumber'] as int? ?? 0,
      state: json['state'] as String? ?? 'blank',
      confidence: (json['confidence'] as num?)?.toDouble() ?? 0,
      selectedOption: json['selectedOption'] as String?,
      isCorrect: json['isCorrect'] as bool?,
    );
  }

  final int questionNumber;
  final String state;
  final double confidence;
  final String? selectedOption;
  final bool? isCorrect;

  bool get isFilled => state == 'filled' && selectedOption != null;

  LocalOmrAnswer copyWith({
    int? questionNumber,
    String? state,
    double? confidence,
    String? selectedOption,
    bool clearSelectedOption = false,
    bool? isCorrect,
    bool clearIsCorrect = false,
  }) {
    return LocalOmrAnswer(
      questionNumber: questionNumber ?? this.questionNumber,
      state: state ?? this.state,
      confidence: confidence ?? this.confidence,
      selectedOption: clearSelectedOption
          ? null
          : (selectedOption ?? this.selectedOption),
      isCorrect: clearIsCorrect ? null : (isCorrect ?? this.isCorrect),
    );
  }

  Map<String, dynamic> toJson() {
    return <String, dynamic>{
      'questionNumber': questionNumber,
      'state': state,
      'confidence': confidence,
      'selectedOption': selectedOption,
      'isCorrect': isCorrect,
    };
  }
}

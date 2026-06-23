class MobileExamCourse {
  const MobileExamCourse({
    required this.id,
    required this.name,
    required this.code,
  });

  factory MobileExamCourse.fromJson(Map<String, dynamic> json) {
    return MobileExamCourse(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      code: json['code'] as String? ?? '',
    );
  }

  final String id;
  final String name;
  final String code;

  String get displayName {
    final cleaned = cleanUserFacingText(name);
    if (cleaned.isNotEmpty) {
      return cleaned;
    }

    return 'Curso';
  }
}

class MobileExam {
  const MobileExam({
    required this.id,
    required this.title,
    required this.type,
    required this.templateType,
    required this.totalQuestions,
    required this.optionsCount,
    required this.status,
    required this.course,
    required this.organizationId,
    required this.courseId,
    required this.createdByUserId,
    required this.createdAt,
    required this.updatedAt,
    this.sessionConfig,
    this.publishedAt,
  });

  factory MobileExam.fromJson(Map<String, dynamic> json) {
    return MobileExam(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      type: json['type'] as String? ?? 'STANDARD',
      templateType: json['templateType'] as String? ?? 'STANDARD_V1',
      totalQuestions: json['totalQuestions'] as int? ?? 0,
      optionsCount: json['optionsCount'] as int? ?? 0,
      status: json['status'] as String? ?? 'DRAFT',
      course: MobileExamCourse.fromJson(
        (json['course'] as Map<String, dynamic>?) ?? const <String, dynamic>{},
      ),
      organizationId: json['organizationId'] as String? ?? '',
      courseId: json['courseId'] as String? ?? '',
      createdByUserId: json['createdByUserId'] as String? ?? '',
      sessionConfig: json['sessionConfig'] is Map<String, dynamic>
          ? json['sessionConfig'] as Map<String, dynamic>
          : null,
      publishedAt: json['publishedAt'] as String?,
      createdAt: json['createdAt'] as String? ?? '',
      updatedAt: json['updatedAt'] as String? ?? '',
    );
  }

  final String id;
  final String title;
  final String type;
  final String templateType;
  final int totalQuestions;
  final int optionsCount;
  final String status;
  final MobileExamCourse course;
  final String organizationId;
  final String courseId;
  final String createdByUserId;
  final Map<String, dynamic>? sessionConfig;
  final String? publishedAt;
  final String createdAt;
  final String updatedAt;

  String get displayTitle {
    final cleaned = cleanUserFacingText(title);
    if (cleaned.isNotEmpty && cleaned.toLowerCase() != 'examen') {
      return cleaned;
    }

    final courseName = course.displayName;
    return courseName == 'Curso' ? 'Evaluación' : 'Evaluación de $courseName';
  }

  String get subtitle {
    final courseName = course.displayName;
    return '$courseName · $totalQuestions preguntas';
  }

  String get statusLabel {
    switch (status) {
      case 'PUBLISHED':
        return 'Disponible';
      case 'CLOSED':
        return 'Cerrada';
      case 'ARCHIVED':
        return 'Archivada';
      default:
        return 'En preparación';
    }
  }

  bool get isSimulacro {
    return type == 'SIMULACRO_ICFES' ||
        templateType == 'SIMULACRO_ICFES_V1' ||
        templateType == 'SIMULACRO_ICFES_V2_VERTICAL';
  }

  MobileExamSessionConfig? get parsedSessionConfig {
    final raw = sessionConfig;
    if (raw == null) {
      return null;
    }

    return MobileExamSessionConfig.fromJson(raw);
  }
}

class MobileExamAnswerKeyEntry {
  const MobileExamAnswerKeyEntry({
    required this.questionNumber,
    required this.correctOption,
    required this.scoreWeight,
  });

  factory MobileExamAnswerKeyEntry.fromJson(Map<String, dynamic> json) {
    return MobileExamAnswerKeyEntry(
      questionNumber: json['questionNumber'] as int? ?? 0,
      correctOption: json['correctOption'] as String? ?? '',
      scoreWeight: (json['scoreWeight'] as num?)?.toDouble() ?? 0,
    );
  }

  final int questionNumber;
  final String correctOption;
  final double scoreWeight;
}

class MobileExamAnswerKey {
  const MobileExamAnswerKey({
    required this.id,
    required this.examId,
    required this.version,
    required this.totalQuestions,
    required this.optionsCount,
    required this.answers,
    this.breakdown,
  });

  factory MobileExamAnswerKey.fromJson(Map<String, dynamic> json) {
    final rawAnswers = json['answers'];

    return MobileExamAnswerKey(
      id: json['id'] as String? ?? '',
      examId: json['examId'] as String? ?? '',
      version: json['version'] as int? ?? 0,
      totalQuestions: json['totalQuestions'] as int? ?? 0,
      optionsCount: json['optionsCount'] as int? ?? 0,
      breakdown: json['breakdown'] is Map<String, dynamic>
          ? MobileExamAnswerKeyBreakdown.fromJson(
              json['breakdown'] as Map<String, dynamic>,
            )
          : null,
      answers: rawAnswers is List
          ? rawAnswers
                .whereType<Map<String, dynamic>>()
                .map(MobileExamAnswerKeyEntry.fromJson)
                .toList()
          : const <MobileExamAnswerKeyEntry>[],
    );
  }

  final String id;
  final String examId;
  final int version;
  final int totalQuestions;
  final int optionsCount;
  final MobileExamAnswerKeyBreakdown? breakdown;
  final List<MobileExamAnswerKeyEntry> answers;

  bool get hasSimulacroBreakdown => breakdown != null;
}

class MobileExamAnswerKeyBreakdown {
  const MobileExamAnswerKeyBreakdown({
    required this.totalWeight,
    required this.sessions,
    required this.subjects,
    required this.estimatedGlobal,
  });

  factory MobileExamAnswerKeyBreakdown.fromJson(Map<String, dynamic> json) {
    final rawSessions = json['sessions'];
    final rawSubjects = json['subjects'];

    return MobileExamAnswerKeyBreakdown(
      totalWeight: (json['totalWeight'] as num?)?.toDouble() ?? 0,
      sessions: rawSessions is List
          ? rawSessions
                .whereType<Map<String, dynamic>>()
                .map(MobileExamAnswerKeySessionBreakdown.fromJson)
                .toList()
          : const <MobileExamAnswerKeySessionBreakdown>[],
      subjects: rawSubjects is List
          ? rawSubjects
                .whereType<Map<String, dynamic>>()
                .map(MobileExamAnswerKeySubjectBreakdown.fromJson)
                .toList()
          : const <MobileExamAnswerKeySubjectBreakdown>[],
      estimatedGlobal: MobileExamAnswerKeyEstimatedGlobalBlueprint.fromJson(
        (json['estimatedGlobal'] as Map<String, dynamic>?) ??
            const <String, dynamic>{},
      ),
    );
  }

  final double totalWeight;
  final List<MobileExamAnswerKeySessionBreakdown> sessions;
  final List<MobileExamAnswerKeySubjectBreakdown> subjects;
  final MobileExamAnswerKeyEstimatedGlobalBlueprint estimatedGlobal;
}

class MobileExamAnswerKeySessionBreakdown {
  const MobileExamAnswerKeySessionBreakdown({
    required this.sessionNumber,
    required this.name,
    required this.questionCount,
    required this.totalWeight,
    required this.sections,
  });

  factory MobileExamAnswerKeySessionBreakdown.fromJson(
    Map<String, dynamic> json,
  ) {
    final rawSections = json['sections'];

    return MobileExamAnswerKeySessionBreakdown(
      sessionNumber: json['sessionNumber'] as int? ?? 0,
      name: json['name'] as String? ?? '',
      questionCount: json['questionCount'] as int? ?? 0,
      totalWeight: (json['totalWeight'] as num?)?.toDouble() ?? 0,
      sections: rawSections is List
          ? rawSections
                .whereType<Map<String, dynamic>>()
                .map(MobileExamAnswerKeySectionBreakdown.fromJson)
                .toList()
          : const <MobileExamAnswerKeySectionBreakdown>[],
    );
  }

  final int sessionNumber;
  final String name;
  final int questionCount;
  final double totalWeight;
  final List<MobileExamAnswerKeySectionBreakdown> sections;
}

class MobileExamAnswerKeySectionBreakdown {
  const MobileExamAnswerKeySectionBreakdown({
    required this.sectionCode,
    required this.subjectCode,
    required this.name,
    required this.sessionNumber,
    required this.questionCount,
    required this.questionStart,
    required this.questionEnd,
    required this.displayQuestionStart,
    required this.displayQuestionEnd,
    required this.optionLabels,
    required this.totalWeight,
  });

  factory MobileExamAnswerKeySectionBreakdown.fromJson(
    Map<String, dynamic> json,
  ) {
    final rawOptionLabels = json['optionLabels'];

    return MobileExamAnswerKeySectionBreakdown(
      sectionCode: json['sectionCode'] as String? ?? '',
      subjectCode: json['subjectCode'] as String? ?? '',
      name: json['name'] as String? ?? '',
      sessionNumber: json['sessionNumber'] as int? ?? 0,
      questionCount: json['questionCount'] as int? ?? 0,
      questionStart: json['questionStart'] as int? ?? 0,
      questionEnd: json['questionEnd'] as int? ?? 0,
      displayQuestionStart: json['displayQuestionStart'] as int? ?? 0,
      displayQuestionEnd: json['displayQuestionEnd'] as int? ?? 0,
      optionLabels: rawOptionLabels is List
          ? rawOptionLabels.whereType<String>().toList()
          : const <String>[],
      totalWeight: (json['totalWeight'] as num?)?.toDouble() ?? 0,
    );
  }

  final String sectionCode;
  final String subjectCode;
  final String name;
  final int sessionNumber;
  final int questionCount;
  final int questionStart;
  final int questionEnd;
  final int displayQuestionStart;
  final int displayQuestionEnd;
  final List<String> optionLabels;
  final double totalWeight;

  bool containsQuestion(int questionNumber) {
    return questionNumber >= questionStart && questionNumber <= questionEnd;
  }

  int displayQuestionNumberFor(int questionNumber) {
    return displayQuestionStart + (questionNumber - questionStart);
  }
}

class MobileExamAnswerKeySubjectBreakdown {
  const MobileExamAnswerKeySubjectBreakdown({
    required this.subjectCode,
    required this.name,
    required this.questionCount,
    required this.totalWeight,
    required this.sessionNumbers,
    required this.icfesComponentWeight,
    required this.includedInEstimatedGlobal,
  });

  factory MobileExamAnswerKeySubjectBreakdown.fromJson(
    Map<String, dynamic> json,
  ) {
    final rawSessionNumbers = json['sessionNumbers'];

    return MobileExamAnswerKeySubjectBreakdown(
      subjectCode: json['subjectCode'] as String? ?? '',
      name: json['name'] as String? ?? '',
      questionCount: json['questionCount'] as int? ?? 0,
      totalWeight: (json['totalWeight'] as num?)?.toDouble() ?? 0,
      sessionNumbers: rawSessionNumbers is List
          ? rawSessionNumbers
                .whereType<num>()
                .map((value) => value.toInt())
                .toList()
          : const <int>[],
      icfesComponentWeight: (json['icfesComponentWeight'] as num?)?.toDouble(),
      includedInEstimatedGlobal:
          json['includedInEstimatedGlobal'] as bool? ?? false,
    );
  }

  final String subjectCode;
  final String name;
  final int questionCount;
  final double totalWeight;
  final List<int> sessionNumbers;
  final double? icfesComponentWeight;
  final bool includedInEstimatedGlobal;
}

class MobileExamAnswerKeyEstimatedGlobalBlueprint {
  const MobileExamAnswerKeyEstimatedGlobalBlueprint({
    required this.formula,
    required this.requiredSubjectCodes,
    required this.availableSubjectCodes,
    required this.missingSubjectCodes,
    required this.ready,
  });

  factory MobileExamAnswerKeyEstimatedGlobalBlueprint.fromJson(
    Map<String, dynamic> json,
  ) {
    return MobileExamAnswerKeyEstimatedGlobalBlueprint(
      formula: json['formula'] as String? ?? '',
      requiredSubjectCodes: _readStringList(json['requiredSubjectCodes']),
      availableSubjectCodes: _readStringList(json['availableSubjectCodes']),
      missingSubjectCodes: _readStringList(json['missingSubjectCodes']),
      ready: json['ready'] as bool? ?? false,
    );
  }

  final String formula;
  final List<String> requiredSubjectCodes;
  final List<String> availableSubjectCodes;
  final List<String> missingSubjectCodes;
  final bool ready;
}

class MobileExamSessionConfig {
  const MobileExamSessionConfig({
    required this.version,
    required this.totalQuestions,
    required this.maxOptionsCount,
    required this.sessions,
  });

  factory MobileExamSessionConfig.fromJson(Map<String, dynamic> json) {
    final rawSessions = json['sessions'];

    return MobileExamSessionConfig(
      version: json['version'] as int? ?? 1,
      totalQuestions: json['totalQuestions'] as int? ?? 0,
      maxOptionsCount: json['maxOptionsCount'] as int? ?? 0,
      sessions: rawSessions is List
          ? rawSessions
                .whereType<Map<String, dynamic>>()
                .map(MobileExamSessionConfigSession.fromJson)
                .toList()
          : const <MobileExamSessionConfigSession>[],
    );
  }

  final int version;
  final int totalQuestions;
  final int maxOptionsCount;
  final List<MobileExamSessionConfigSession> sessions;
}

class MobileExamSessionConfigSession {
  const MobileExamSessionConfigSession({
    required this.sessionNumber,
    required this.name,
    required this.questionCount,
    required this.questionStart,
    required this.questionEnd,
    required this.displayQuestionStart,
    required this.displayQuestionEnd,
    required this.sections,
  });

  factory MobileExamSessionConfigSession.fromJson(Map<String, dynamic> json) {
    final rawSections = json['sections'];

    return MobileExamSessionConfigSession(
      sessionNumber: json['sessionNumber'] as int? ?? 0,
      name: json['name'] as String? ?? '',
      questionCount: json['questionCount'] as int? ?? 0,
      questionStart: json['questionStart'] as int? ?? 0,
      questionEnd: json['questionEnd'] as int? ?? 0,
      displayQuestionStart: json['displayQuestionStart'] as int? ?? 0,
      displayQuestionEnd: json['displayQuestionEnd'] as int? ?? 0,
      sections: rawSections is List
          ? rawSections
                .whereType<Map<String, dynamic>>()
                .map(MobileExamSessionConfigSection.fromJson)
                .toList()
          : const <MobileExamSessionConfigSection>[],
    );
  }

  final int sessionNumber;
  final String name;
  final int questionCount;
  final int questionStart;
  final int questionEnd;
  final int displayQuestionStart;
  final int displayQuestionEnd;
  final List<MobileExamSessionConfigSection> sections;
}

class MobileExamSessionConfigSection {
  const MobileExamSessionConfigSection({
    required this.sectionCode,
    required this.subjectCode,
    required this.name,
    required this.questionCount,
    required this.questionStart,
    required this.questionEnd,
    required this.displayQuestionStart,
    required this.displayQuestionEnd,
    required this.optionLabels,
    required this.optionsCount,
  });

  factory MobileExamSessionConfigSection.fromJson(Map<String, dynamic> json) {
    final rawOptionLabels = json['optionLabels'];

    return MobileExamSessionConfigSection(
      sectionCode: json['sectionCode'] as String? ?? '',
      subjectCode: json['subjectCode'] as String? ?? '',
      name: json['name'] as String? ?? '',
      questionCount: json['questionCount'] as int? ?? 0,
      questionStart: json['questionStart'] as int? ?? 0,
      questionEnd: json['questionEnd'] as int? ?? 0,
      displayQuestionStart: json['displayQuestionStart'] as int? ?? 0,
      displayQuestionEnd: json['displayQuestionEnd'] as int? ?? 0,
      optionLabels: rawOptionLabels is List
          ? rawOptionLabels.whereType<String>().toList()
          : const <String>[],
      optionsCount: json['optionsCount'] as int? ?? 0,
    );
  }

  final String sectionCode;
  final String subjectCode;
  final String name;
  final int questionCount;
  final int questionStart;
  final int questionEnd;
  final int displayQuestionStart;
  final int displayQuestionEnd;
  final List<String> optionLabels;
  final int optionsCount;

  bool containsQuestion(int questionNumber) {
    return questionNumber >= questionStart && questionNumber <= questionEnd;
  }
}

class MobileExamSheetStudent {
  const MobileExamSheetStudent({
    required this.id,
    required this.studentCode,
    required this.firstName,
    this.lastName,
  });

  factory MobileExamSheetStudent.fromJson(Map<String, dynamic> json) {
    return MobileExamSheetStudent(
      id: json['id'] as String? ?? '',
      studentCode: json['studentCode'] as String? ?? '',
      firstName: json['firstName'] as String? ?? '',
      lastName: json['lastName'] as String?,
    );
  }

  final String id;
  final String studentCode;
  final String firstName;
  final String? lastName;

  String get fullName => [
    firstName,
    lastName,
  ].whereType<String>().where((part) => part.isNotEmpty).join(' ');
}

class MobileExamSheet {
  const MobileExamSheet({
    required this.id,
    required this.examId,
    required this.studentId,
    required this.uniquePrintCode,
    required this.status,
    required this.student,
    required this.createdAt,
    required this.updatedAt,
    this.pdfUrl,
  });

  factory MobileExamSheet.fromJson(Map<String, dynamic> json) {
    return MobileExamSheet(
      id: json['id'] as String? ?? '',
      examId: json['examId'] as String? ?? '',
      studentId: json['studentId'] as String? ?? '',
      uniquePrintCode: json['uniquePrintCode'] as String? ?? '',
      status: json['status'] as String? ?? 'GENERATED',
      pdfUrl: json['pdfUrl'] as String?,
      student: MobileExamSheetStudent.fromJson(
        (json['student'] as Map<String, dynamic>?) ?? const <String, dynamic>{},
      ),
      createdAt: json['createdAt'] as String? ?? '',
      updatedAt: json['updatedAt'] as String? ?? '',
    );
  }

  final String id;
  final String examId;
  final String studentId;
  final String uniquePrintCode;
  final String status;
  final String? pdfUrl;
  final MobileExamSheetStudent student;
  final String createdAt;
  final String updatedAt;

  MobileExamSheet copyWith({String? status, String? updatedAt}) {
    return MobileExamSheet(
      id: id,
      examId: examId,
      studentId: studentId,
      uniquePrintCode: uniquePrintCode,
      status: status ?? this.status,
      pdfUrl: pdfUrl,
      student: student,
      createdAt: createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  String get barcodeValue {
    final normalized = id.trim().toUpperCase();
    final suffix = normalized.length > 8
        ? normalized.substring(normalized.length - 8)
        : normalized;
    return 'S$suffix';
  }

  String get statusLabel {
    switch (status.toUpperCase()) {
      case 'UPLOADED':
        return 'Subida';
      case 'NEEDS_REVIEW':
        return 'Pendiente de revisión';
      case 'REVIEWED':
        return 'Revisada';
      case 'GRADED':
        return 'Calificada';
      default:
        return 'Generada';
    }
  }

  bool get hasFinalResult {
    final normalized = status.toUpperCase();
    return normalized == 'REVIEWED' || normalized == 'GRADED';
  }
}

String cleanUserFacingText(String value) {
  final cleaned = value
      .replaceAll(RegExp(r'\bomr\b', caseSensitive: false), ' ')
      .replaceAll(RegExp(r'\bapi\b', caseSensitive: false), ' ')
      .replaceAll(RegExp(r'\bback(?:end)?\b', caseSensitive: false), ' ')
      .replaceAll(RegExp(r'\bprueba[-_\s]*omr\b', caseSensitive: false), ' ')
      .replaceAll(RegExp(r'\bejemplo\b', caseSensitive: false), ' ')
      .replaceAll(RegExp(r'\bexample\b', caseSensitive: false), ' ')
      .replaceAll(RegExp(r'\bcaso\b', caseSensitive: false), ' ')
      .replaceAll(RegExp(r'[()_\-]+'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();

  return cleaned;
}

List<String> _readStringList(Object? raw) {
  if (raw is! List) {
    return const <String>[];
  }

  return raw.whereType<String>().toList();
}

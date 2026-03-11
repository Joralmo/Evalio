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
}

class MobileExam {
  const MobileExam({
    required this.id,
    required this.title,
    required this.totalQuestions,
    required this.optionsCount,
    required this.status,
    required this.course,
    required this.organizationId,
    required this.courseId,
    required this.createdByUserId,
    required this.createdAt,
    required this.updatedAt,
    this.publishedAt,
  });

  factory MobileExam.fromJson(Map<String, dynamic> json) {
    return MobileExam(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      totalQuestions: json['totalQuestions'] as int? ?? 0,
      optionsCount: json['optionsCount'] as int? ?? 0,
      status: json['status'] as String? ?? 'DRAFT',
      course: MobileExamCourse.fromJson(
        (json['course'] as Map<String, dynamic>?) ?? const <String, dynamic>{},
      ),
      organizationId: json['organizationId'] as String? ?? '',
      courseId: json['courseId'] as String? ?? '',
      createdByUserId: json['createdByUserId'] as String? ?? '',
      publishedAt: json['publishedAt'] as String?,
      createdAt: json['createdAt'] as String? ?? '',
      updatedAt: json['updatedAt'] as String? ?? '',
    );
  }

  final String id;
  final String title;
  final int totalQuestions;
  final int optionsCount;
  final String status;
  final MobileExamCourse course;
  final String organizationId;
  final String courseId;
  final String createdByUserId;
  final String? publishedAt;
  final String createdAt;
  final String updatedAt;

  String get statusLabel {
    switch (status) {
      case 'PUBLISHED':
        return 'Publicado';
      case 'CLOSED':
        return 'Cerrado';
      case 'ARCHIVED':
        return 'Archivado';
      default:
        return 'Borrador';
    }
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
  });

  factory MobileExamAnswerKey.fromJson(Map<String, dynamic> json) {
    final rawAnswers = json['answers'];

    return MobileExamAnswerKey(
      id: json['id'] as String? ?? '',
      examId: json['examId'] as String? ?? '',
      version: json['version'] as int? ?? 0,
      totalQuestions: json['totalQuestions'] as int? ?? 0,
      optionsCount: json['optionsCount'] as int? ?? 0,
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
  final List<MobileExamAnswerKeyEntry> answers;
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

  String get fullName =>
      [firstName, lastName]
          .whereType<String>()
          .where((part) => part.isNotEmpty)
          .join(' ');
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

  String get barcodeValue => id.toUpperCase();
}

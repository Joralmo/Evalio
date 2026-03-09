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

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExamSheetStatus, ScanStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueryGradeResultsDto } from './dto/query-grade-results.dto';
import type {
  GradeResultItem,
  GradeResultRecord,
  GradeResultsResponse,
  GradeReviewStatus,
} from './grades.types';
import { gradeResultArgs } from './grades.types';

interface ResolvedGradeFilters {
  courseId: string | null;
  examId: string | null;
  examTitle: string | null;
}

@Injectable()
export class GradesService {
  constructor(private readonly prisma: PrismaService) {}

  async findResults(
    organizationId: string,
    query: QueryGradeResultsDto,
  ): Promise<GradeResultsResponse> {
    const filters = await this.resolveFilters(organizationId, query);
    const gradeItems = await this.findGradeResultItems(organizationId, filters);

    return {
      message: 'Resultados cargados correctamente.',
      data: gradeItems,
      meta: {
        total: gradeItems.length,
        filters: {
          courseId: filters.courseId,
          examId: filters.examId,
        },
      },
    };
  }

  async exportResultsCsv(
    organizationId: string,
    query: QueryGradeResultsDto,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const filters = await this.resolveFilters(organizationId, query);

    if (!filters.examId || !filters.examTitle) {
      throw new BadRequestException(
        'Debes elegir un examen para exportar los resultados.',
      );
    }

    const gradeItems = await this.findGradeResultItems(organizationId, filters);
    const csv = this.buildCsv(gradeItems);

    return {
      filename: this.buildCsvFilename(filters.examTitle, filters.examId),
      buffer: Buffer.from(`\uFEFF${csv}`, 'utf8'),
    };
  }

  private async resolveFilters(
    organizationId: string,
    query: QueryGradeResultsDto,
  ): Promise<ResolvedGradeFilters> {
    const courseId = query.courseId?.trim() || null;
    const examId = query.examId?.trim() || null;
    let examTitle: string | null = null;

    if (courseId) {
      await this.assertOwnedCourseOrThrow(organizationId, courseId);
    }

    if (examId) {
      const exam = await this.assertOwnedExamOrThrow(organizationId, examId);
      examTitle = exam.title;

      if (courseId && exam.courseId !== courseId) {
        throw new BadRequestException(
          'El examen elegido no pertenece al curso seleccionado.',
        );
      }
    }

    return {
      courseId,
      examId,
      examTitle,
    };
  }

  private async findGradeResultItems(
    organizationId: string,
    filters: ResolvedGradeFilters,
  ): Promise<GradeResultItem[]> {
    const grades = await this.prisma.grade.findMany({
      where: {
        examSheet: {
          exam: {
            organizationId,
            ...(filters.courseId ? { courseId: filters.courseId } : {}),
            ...(filters.examId ? { id: filters.examId } : {}),
          },
        },
      },
      include: gradeResultArgs.include,
      orderBy: [
        {
          examSheet: {
            exam: {
              title: 'asc',
            },
          },
        },
        {
          examSheet: {
            student: {
              studentCode: 'asc',
            },
          },
        },
        {
          gradedAt: 'desc',
        },
      ],
    });

    return grades.map((grade) => this.toGradeResultItem(grade));
  }

  private async assertOwnedCourseOrThrow(
    organizationId: string,
    courseId: string,
  ): Promise<void> {
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!course) {
      throw new NotFoundException('No encontramos el curso solicitado.');
    }
  }

  private async assertOwnedExamOrThrow(
    organizationId: string,
    examId: string,
  ): Promise<{ id: string; courseId: string; title: string }> {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        organizationId,
      },
      select: {
        id: true,
        courseId: true,
        title: true,
      },
    });

    if (!exam) {
      throw new NotFoundException('No encontramos el examen solicitado.');
    }

    return exam;
  }

  private toGradeResultItem(grade: GradeResultRecord): GradeResultItem {
    const maxScore = Number(grade.maxScore.toString());
    const numericScore = Number(grade.score.toString());
    const percentage =
      maxScore > 0 ? Number(((numericScore / maxScore) * 100).toFixed(2)) : 0;

    return {
      id: grade.id,
      examSheetId: grade.examSheetId,
      uniquePrintCode: grade.examSheet.uniquePrintCode,
      course: {
        id: grade.examSheet.exam.course.id,
        name: grade.examSheet.exam.course.name,
        code: grade.examSheet.exam.course.code,
      },
      exam: {
        id: grade.examSheet.exam.id,
        title: grade.examSheet.exam.title,
        courseId: grade.examSheet.exam.courseId,
      },
      student: {
        id: grade.examSheet.student.id,
        studentCode: grade.examSheet.student.studentCode,
        firstName: grade.examSheet.student.firstName,
        lastName: grade.examSheet.student.lastName ?? null,
        fullName: `${grade.examSheet.student.firstName} ${
          grade.examSheet.student.lastName ?? ''
        }`.trim(),
      },
      score: grade.score.toString(),
      maxScore: grade.maxScore.toString(),
      percentage,
      correctCount: grade.correctCount,
      incorrectCount: grade.incorrectCount,
      blankCount: grade.blankCount,
      reviewStatus: this.resolveReviewStatus(grade),
      isFinal: grade.isFinal,
      requiresReview: grade.requiresReview,
      gradedAt: grade.gradedAt.toISOString(),
      reviewedAt: grade.reviewedAt?.toISOString() ?? null,
    };
  }

  private resolveReviewStatus(grade: GradeResultRecord): GradeReviewStatus {
    if (
      grade.requiresReview ||
      grade.examSheet.status === ExamSheetStatus.NEEDS_REVIEW ||
      grade.basedOnScan?.status === ScanStatus.NEEDS_REVIEW
    ) {
      return 'NEEDS_REVIEW';
    }

    if (
      grade.isFinal ||
      grade.examSheet.status === ExamSheetStatus.REVIEWED ||
      grade.examSheet.status === ExamSheetStatus.GRADED
    ) {
      return 'REVIEWED';
    }

    return 'PENDING';
  }

  private buildCsv(results: GradeResultItem[]): string {
    const header = [
      'student',
      'studentCode',
      'score',
      'percentage',
      'reviewed',
    ];
    const rows = results.map((result) => [
      result.student.fullName,
      result.student.studentCode,
      `${result.score}/${result.maxScore}`,
      `${result.percentage.toFixed(2)}%`,
      result.reviewStatus === 'REVIEWED' ? 'yes' : 'no',
    ]);

    return [header, ...rows]
      .map((row) => row.map((value) => this.escapeCsvValue(value)).join(','))
      .join('\n');
  }

  private escapeCsvValue(value: string): string {
    if (/[",\n]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }

    return value;
  }

  private buildCsvFilename(examTitle: string, examId: string): string {
    const normalizedTitle = examTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);

    return `${normalizedTitle || 'evalio-results'}-${examId}-results.csv`;
  }
}

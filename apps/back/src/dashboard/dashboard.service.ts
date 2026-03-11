import { Injectable } from '@nestjs/common';
import { ExamStatus, ScanAnswerStatus, ScanStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  DashboardOverviewResponse,
  DashboardRecentExamItem,
} from './dashboard.types';

const scanStatusUploaded = 'UPLOADED' as unknown as ScanStatus;
const scanStatusProcessing = 'PROCESSING' as unknown as ScanStatus;
const scanStatusNeedsReview = 'NEEDS_REVIEW' as unknown as ScanStatus;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(
    organizationId: string,
  ): Promise<DashboardOverviewResponse> {
    const startOfWeek = this.getStartOfWeek(new Date());

    const [
      activeExams,
      examsCreatedThisWeek,
      registeredStudents,
      activeCourses,
      scannedSheets,
      pendingReviewScans,
      processedAnswerCount,
      detectedAnswerCount,
      recentExams,
    ] = await Promise.all([
      this.prisma.exam.count({
        where: {
          organizationId,
          status: {
            not: ExamStatus.ARCHIVED,
          },
        },
      }),
      this.prisma.exam.count({
        where: {
          organizationId,
          status: {
            not: ExamStatus.ARCHIVED,
          },
          createdAt: {
            gte: startOfWeek,
          },
        },
      }),
      this.prisma.student.count({
        where: {
          organizationId,
        },
      }),
      this.prisma.course.count({
        where: {
          organizationId,
          OR: [
            {
              students: {
                some: {},
              },
            },
            {
              exams: {
                some: {},
              },
            },
          ],
        },
      }),
      this.prisma.scan.count({
        where: {
          exam: {
            organizationId,
          },
        },
      }),
      this.prisma.scan.count({
        where: {
          exam: {
            organizationId,
          },
          status: {
            in: [
              scanStatusUploaded,
              scanStatusProcessing,
              scanStatusNeedsReview,
            ],
          },
        },
      }),
      this.prisma.scanAnswer.count({
        where: {
          scan: {
            exam: {
              organizationId,
            },
          },
        },
      }),
      this.prisma.scanAnswer.count({
        where: {
          scan: {
            exam: {
              organizationId,
            },
          },
          status: ScanAnswerStatus.DETECTED,
        },
      }),
      this.prisma.exam.findMany({
        where: {
          organizationId,
        },
        orderBy: [{ updatedAt: 'desc' }],
        take: 4,
        select: {
          id: true,
          title: true,
          status: true,
          updatedAt: true,
          course: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          _count: {
            select: {
              scans: true,
            },
          },
        },
      }),
    ]);

    return {
      message: 'Resumen del dashboard cargado correctamente.',
      data: {
        summary: {
          activeExams,
          examsCreatedThisWeek,
          registeredStudents,
          activeCourses,
          scannedSheets,
          readingEffectiveness:
            processedAnswerCount > 0
              ? Math.round((detectedAnswerCount / processedAnswerCount) * 100)
              : null,
          processedAnswerCount,
          pendingReviewScans,
        },
        recentExams: recentExams.map((exam) => this.toRecentExamItem(exam)),
      },
    };
  }

  private toRecentExamItem(exam: {
    id: string;
    title: string;
    status: ExamStatus;
    updatedAt: Date;
    course: {
      id: string;
      name: string;
      code: string;
    };
    _count: {
      scans: number;
    };
  }): DashboardRecentExamItem {
    return {
      id: exam.id,
      title: exam.title,
      status: exam.status,
      updatedAt: exam.updatedAt.toISOString(),
      course: exam.course,
      scanCount: exam._count.scans,
    };
  }

  private getStartOfWeek(date: Date): Date {
    const startOfWeek = new Date(date);
    const dayOfWeek = startOfWeek.getDay();
    const daysSinceMonday = (dayOfWeek + 6) % 7;

    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - daysSinceMonday);

    return startOfWeek;
  }
}

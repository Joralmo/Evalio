import { Prisma } from '@prisma/client';

export const gradeResultArgs = Prisma.validator<Prisma.GradeDefaultArgs>()({
  include: {
    basedOnScan: {
      select: {
        id: true,
        status: true,
      },
    },
    examSheet: {
      select: {
        id: true,
        status: true,
        uniquePrintCode: true,
        exam: {
          select: {
            id: true,
            title: true,
            courseId: true,
            course: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },
          },
        },
        student: {
          select: {
            id: true,
            studentCode: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    },
  },
});

export type GradeResultRecord = Prisma.GradeGetPayload<typeof gradeResultArgs>;

export type GradeReviewStatus = 'PENDING' | 'NEEDS_REVIEW' | 'REVIEWED';

export interface GradeCourseItem {
  id: string;
  name: string;
  code: string;
}

export interface GradeExamItem {
  id: string;
  title: string;
  courseId: string;
}

export interface GradeStudentItem {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string | null;
  fullName: string;
}

export interface GradeResultItem {
  id: string;
  examSheetId: string;
  uniquePrintCode: string;
  course: GradeCourseItem;
  exam: GradeExamItem;
  student: GradeStudentItem;
  score: string;
  maxScore: string;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  blankCount: number;
  reviewStatus: GradeReviewStatus;
  isFinal: boolean;
  requiresReview: boolean;
  gradedAt: string;
  reviewedAt: string | null;
}

export interface GradeResultsResponse {
  message: string;
  data: GradeResultItem[];
  meta: {
    total: number;
    filters: {
      courseId: string | null;
      examId: string | null;
    };
  };
}

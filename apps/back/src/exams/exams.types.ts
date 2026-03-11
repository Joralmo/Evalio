import {
  AnswerOption,
  ExamSheetStatus,
  ExamStatus,
  Prisma,
} from '@prisma/client';

export const examWithRelationsArgs = Prisma.validator<Prisma.ExamDefaultArgs>()(
  {
    include: {
      course: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },
      createdByUser: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  },
);

export type ExamWithRelations = Prisma.ExamGetPayload<
  typeof examWithRelationsArgs
>;

export interface ExamCourseItem {
  id: string;
  name: string;
  code: string;
}

export interface ExamCreatedByItem {
  id: string;
  fullName: string;
  email: string;
}

export interface ExamItem {
  id: string;
  organizationId: string;
  courseId: string;
  createdByUserId: string;
  title: string;
  totalQuestions: number;
  optionsCount: number;
  status: ExamStatus;
  publishedAt: string | null;
  course: ExamCourseItem;
  createdByUser: ExamCreatedByItem;
  createdAt: string;
  updatedAt: string;
}

export interface ExamResponse {
  message: string;
  data: ExamItem;
}

export interface ExamListResponse {
  message: string;
  data: ExamItem[];
  meta: {
    total: number;
  };
}

export interface ExamAnswerKeyEntryItem {
  questionNumber: number;
  correctOption: AnswerOption;
  scoreWeight: number;
}

export interface ExamAnswerKeySummary {
  id: string;
  questionCount: number;
  optionCount: number;
}

export interface ExamAnswerKeyItem {
  id: string;
  examId: string;
  version: number;
  totalQuestions: number;
  optionsCount: number;
  answers: ExamAnswerKeyEntryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ExamAnswerKeyResponse {
  message: string;
  data: ExamAnswerKeyItem;
}

export interface ExamSheetStudentItem {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string | null;
}

export interface ExamSheetItem {
  id: string;
  examId: string;
  studentId: string;
  uniquePrintCode: string;
  status: ExamSheetStatus;
  pdfUrl: string | null;
  student: ExamSheetStudentItem;
  createdAt: string;
  updatedAt: string;
}

export interface ExamSheetGenerationResponse {
  message: string;
  data: ExamSheetItem[];
  meta: {
    totalStudentsInCourse: number;
    createdCount: number;
    existingCount: number;
  };
}

export interface ExamSheetListResponse {
  message: string;
  data: ExamSheetItem[];
  meta: {
    total: number;
  };
}

import {
  AnswerOption,
  ExamSheetStatus,
  ExamStatus,
  ExamTemplateType,
  ExamType,
  Prisma,
} from '@prisma/client';
import type { ExamSessionConfig } from './exam-configuration';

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
  type: ExamType;
  templateType: ExamTemplateType;
  totalQuestions: number;
  optionsCount: number;
  sessionConfig: ExamSessionConfig | null;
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
  type: ExamType;
  templateType: ExamTemplateType;
  questionCount: number;
  optionCount: number;
  sessionConfig: ExamSessionConfig | null;
}

export interface ExamAnswerKeyItem {
  id: string;
  examId: string;
  version: number;
  type: ExamType;
  templateType: ExamTemplateType;
  totalQuestions: number;
  optionsCount: number;
  sessionConfig: ExamSessionConfig | null;
  breakdown: ExamAnswerKeyBreakdown | null;
  answers: ExamAnswerKeyEntryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ExamAnswerKeyResponse {
  message: string;
  data: ExamAnswerKeyItem;
}

export interface ExamAnswerKeySectionBreakdownItem {
  sectionCode: string;
  subjectCode: string;
  name: string;
  sessionNumber: number;
  questionCount: number;
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  optionLabels: AnswerOption[];
  totalWeight: number;
}

export interface ExamAnswerKeySessionBreakdownItem {
  sessionNumber: number;
  name: string;
  questionCount: number;
  totalWeight: number;
  sections: ExamAnswerKeySectionBreakdownItem[];
}

export interface ExamAnswerKeySubjectBreakdownItem {
  subjectCode: string;
  name: string;
  questionCount: number;
  totalWeight: number;
  sessionNumbers: number[];
  icfesComponentWeight: number | null;
  includedInEstimatedGlobal: boolean;
}

export interface ExamAnswerKeyEstimatedGlobalBlueprint {
  formula: string;
  requiredSubjectCodes: string[];
  availableSubjectCodes: string[];
  missingSubjectCodes: string[];
  ready: boolean;
}

export interface ExamAnswerKeyBreakdown {
  totalWeight: number;
  sessions: ExamAnswerKeySessionBreakdownItem[];
  subjects: ExamAnswerKeySubjectBreakdownItem[];
  estimatedGlobal: ExamAnswerKeyEstimatedGlobalBlueprint;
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

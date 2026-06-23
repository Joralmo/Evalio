import {
  Prisma,
  type AnswerOption,
  type ExamSheetStatus,
  type ScanAnswerStatus,
  type ScanStatus,
} from '@prisma/client';

export const scanListArgs = Prisma.validator<Prisma.ScanDefaultArgs>()({
  include: {
    exam: {
      select: {
        id: true,
        organizationId: true,
        courseId: true,
        title: true,
        status: true,
        course: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    },
    scannedByUser: {
      select: {
        id: true,
        fullName: true,
        email: true,
      },
    },
    examSheet: {
      select: {
        id: true,
        uniquePrintCode: true,
        status: true,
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

export const scanDetailArgs = Prisma.validator<Prisma.ScanDefaultArgs>()({
  include: {
    exam: {
      select: {
        id: true,
        organizationId: true,
        courseId: true,
        title: true,
        type: true,
        templateType: true,
        status: true,
        questionCount: true,
        optionCount: true,
        sessionConfig: true,
        course: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    },
    scannedByUser: {
      select: {
        id: true,
        fullName: true,
        email: true,
      },
    },
    examSheet: {
      select: {
        id: true,
        uniquePrintCode: true,
        status: true,
        student: {
          select: {
            id: true,
            studentCode: true,
            firstName: true,
            lastName: true,
          },
        },
        grade: {
          select: {
            id: true,
            basedOnScanId: true,
            score: true,
            maxScore: true,
            correctCount: true,
            incorrectCount: true,
            blankCount: true,
            requiresReview: true,
            isFinal: true,
            gradedAt: true,
            reviewedAt: true,
            updatedAt: true,
          },
        },
      },
    },
    scanAnswers: {
      orderBy: {
        questionNumber: 'asc',
      },
    },
  },
});

export type ScanListRecord = Prisma.ScanGetPayload<typeof scanListArgs>;
export type ScanDetailRecord = Prisma.ScanGetPayload<typeof scanDetailArgs>;

export interface ScanExamSummary {
  id: string;
  title: string;
  status: string;
  type?: string;
  templateType?: string;
  totalQuestions?: number;
  optionsCount?: number;
  sessionConfig?: Prisma.JsonValue | null;
  course: {
    id: string;
    name: string;
    code: string;
  };
}

export interface ScanUploadedByItem {
  id: string;
  fullName: string;
  email: string;
}

export interface ScanStudentItem {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string | null;
}

export interface ScanExamSheetItem {
  id: string;
  uniquePrintCode: string;
  status: ExamSheetStatus;
  student: ScanStudentItem;
}

export interface ScanGradeItem {
  id: string;
  basedOnScanId: string | null;
  score: string;
  maxScore: string;
  correctCount: number;
  incorrectCount: number;
  blankCount: number;
  requiresReview: boolean;
  isFinal: boolean;
  gradedAt: string;
  reviewedAt: string | null;
  updatedAt: string;
}

export interface ScanAnswerItem {
  questionNumber: number;
  markedOption: AnswerOption | null;
  status: ScanAnswerStatus;
  confidence: number | null;
}

export interface ScanListItem {
  id: string;
  examId: string;
  examSheetId: string | null;
  clientScanId: string | null;
  status: ScanStatus;
  imageUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  deviceInfo: string | null;
  scannedAt: string | null;
  scannedBy: ScanUploadedByItem | null;
  examSheet: ScanExamSheetItem | null;
  exam: ScanExamSummary;
  createdAt: string;
  updatedAt: string;
}

export interface ScanDetailItem extends ScanListItem {
  answers: ScanAnswerItem[];
  grade: ScanGradeItem | null;
}

export interface ScanResponse {
  message: string;
  data: ScanDetailItem;
}

export interface ScanListResponse {
  message: string;
  data: ScanListItem[];
  meta: {
    total: number;
  };
}

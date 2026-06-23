import type {
  AnswerOption,
  ExamCourseItem,
  ExamStatus,
  ExamSessionConfig,
  ExamTemplateType,
  ExamType,
} from "@/features/exams/exams.types";

export type ScanStatus =
  | "UPLOADED"
  | "PROCESSING"
  | "NEEDS_REVIEW"
  | "REVIEWED"
  | "GRADED"
  | "FAILED";

export type ScanAnswerStatus = "DETECTED" | "BLANK" | "MULTIPLE" | "AMBIGUOUS";
export type ScanReviewChoice =
  | AnswerOption
  | "BLANK"
  | "MULTIPLE"
  | "AMBIGUOUS";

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
  status: string;
  student: ScanStudentItem;
}

export interface ScanExamSummary {
  id: string;
  title: string;
  status: ExamStatus;
  type?: ExamType;
  templateType?: ExamTemplateType;
  totalQuestions?: number;
  optionsCount?: number;
  sessionConfig?: ExamSessionConfig | null;
  course: ExamCourseItem;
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

export interface ScanAnswerItem {
  questionNumber: number;
  markedOption: AnswerOption | null;
  status: ScanAnswerStatus;
  confidence: number | null;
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

export interface ScanDetailItem extends ScanListItem {
  answers: ScanAnswerItem[];
  grade: ScanGradeItem | null;
}

export interface ScanListResponse {
  message: string;
  data: ScanListItem[];
  meta: {
    total: number;
  };
}

export interface ScanResponse {
  message: string;
  data: ScanDetailItem;
}

export type ReviewActionType =
  | "SHEET_FLAGGED"
  | "ANSWER_OVERRIDE"
  | "ANSWER_CONFIRMED"
  | "GRADE_RECALCULATED"
  | "GRADE_CONFIRMED"
  | "SCAN_ACCEPTED"
  | "SCAN_REJECTED"
  | "NOTE_ADDED";

export interface ReviewHistoryActorItem {
  id: string;
  fullName: string;
  email: string;
}

export interface ReviewHistoryItem {
  id: string;
  scanId: string | null;
  gradeId: string | null;
  questionNumber: number | null;
  actionType: ReviewActionType;
  notes: string | null;
  previousValue: unknown;
  newValue: unknown;
  createdAt: string;
  performedBy: ReviewHistoryActorItem;
}

export interface ReviewHistoryResponse {
  message: string;
  data: ReviewHistoryItem[];
  meta: {
    total: number;
  };
}

export interface ReviewScanAnswerInput {
  questionNumber: number;
  markedOption?: AnswerOption;
  status?: ScanAnswerStatus;
  confidence?: number;
}

export interface ReviewScanInput {
  examSheetId?: string;
  studentId?: string;
  answers: ReviewScanAnswerInput[];
  reviewedAt?: string;
  notes?: string;
}

export interface ScanReviewDraftAnswer {
  questionNumber: number;
  choice: ScanReviewChoice;
}

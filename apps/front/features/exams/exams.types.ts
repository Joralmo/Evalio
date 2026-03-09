export type ExamStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
export type AnswerOption = "A" | "B" | "C" | "D" | "E";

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

export interface ExamInput {
  title: string;
  totalQuestions: number;
  optionsCount: number;
  courseId: string;
  status: ExamStatus;
}

export interface ExamFormValues {
  title: string;
  totalQuestions: string;
  optionsCount: string;
  courseId: string;
  status: ExamStatus;
}

export interface ExamFormErrors {
  title?: string;
  totalQuestions?: string;
  optionsCount?: string;
  courseId?: string;
  status?: string;
}

export interface ExamAnswerKeyEntryItem {
  questionNumber: number;
  correctOption: AnswerOption;
  scoreWeight: number;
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

export interface ExamAnswerKeyDraftItem {
  questionNumber: number;
  correctOption: AnswerOption | "";
  scoreWeight: string;
}

export interface SaveExamAnswerKeyInput {
  answers: ExamAnswerKeyEntryItem[];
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
  status: string;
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

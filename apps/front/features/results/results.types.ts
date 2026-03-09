export type GradeReviewStatus = "PENDING" | "NEEDS_REVIEW" | "REVIEWED";

export interface GradeResultCourseItem {
  id: string;
  name: string;
  code: string;
}

export interface GradeResultExamItem {
  id: string;
  title: string;
  courseId: string;
}

export interface GradeResultStudentItem {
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
  course: GradeResultCourseItem;
  exam: GradeResultExamItem;
  student: GradeResultStudentItem;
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

export interface GradeResultsFilters {
  courseId?: string;
  examId?: string;
}

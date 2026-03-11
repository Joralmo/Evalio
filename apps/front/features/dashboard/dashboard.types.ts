import type { ExamStatus } from "@/features/exams/exams.types";

export interface DashboardSummaryItem {
  activeExams: number;
  examsCreatedThisWeek: number;
  registeredStudents: number;
  activeCourses: number;
  scannedSheets: number;
  readingEffectiveness: number | null;
  processedAnswerCount: number;
  pendingReviewScans: number;
}

export interface DashboardRecentExamItem {
  id: string;
  title: string;
  status: ExamStatus;
  updatedAt: string;
  course: {
    id: string;
    name: string;
    code: string;
  };
  scanCount: number;
}

export interface DashboardOverviewItem {
  summary: DashboardSummaryItem;
  recentExams: DashboardRecentExamItem[];
}

export interface DashboardOverviewResponse {
  message: string;
  data: DashboardOverviewItem;
}

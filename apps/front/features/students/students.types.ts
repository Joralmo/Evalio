export interface StudentCourseItem {
  id: string;
  name: string;
  code: string;
}

export interface StudentItem {
  id: string;
  organizationId: string;
  courseId: string | null;
  studentCode: string;
  firstName: string;
  lastName: string | null;
  fullName: string;
  course: StudentCourseItem | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentResponse {
  message: string;
  data: StudentItem;
}

export interface StudentListResponse {
  message: string;
  data: StudentItem[];
  meta: {
    total: number;
    filters: {
      organizationId: string;
      courseId: string | null;
    };
  };
}

export interface StudentInput {
  studentCode: string;
  firstName: string;
  lastName: string | null;
  courseId: string | null;
}

export interface StudentFormValues {
  studentCode: string;
  firstName: string;
  lastName: string;
  courseId: string;
}

export interface StudentFilters {
  courseId?: string;
}

export interface StudentFormErrors {
  studentCode?: string;
  firstName?: string;
  lastName?: string;
}

export interface StudentImportRequest {
  students: StudentInput[];
}

export interface StudentImportResponse {
  message: string;
  data: StudentItem[];
  meta: {
    received: number;
    created: number;
  };
}

export interface StudentImportPreviewRow {
  rowNumber: number;
  studentCode: string;
  firstName: string;
  lastName: string;
  courseCode: string;
  courseId: string | null;
  courseName: string | null;
  errors: string[];
}

export interface StudentImportPreview {
  rows: StudentImportPreviewRow[];
  validStudents: StudentInput[];
  totalCount: number;
  validCount: number;
  invalidCount: number;
}

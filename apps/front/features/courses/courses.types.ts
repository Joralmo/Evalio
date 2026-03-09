export interface CourseItem {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  createdAt: string;
  updatedAt: string;
}

export interface CourseResponse {
  message: string;
  data: CourseItem;
}

export interface CourseListResponse {
  message: string;
  data: CourseItem[];
  meta: {
    total: number;
  };
}

export interface CourseInput {
  name: string;
  code: string;
}

export interface CourseFormErrors {
  name?: string;
  code?: string;
  form?: string;
}

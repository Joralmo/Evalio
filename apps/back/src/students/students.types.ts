import { Prisma } from '@prisma/client';

export const studentWithCourseArgs =
  Prisma.validator<Prisma.StudentDefaultArgs>()({
    include: {
      course: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },
    },
  });

export type StudentWithCourse = Prisma.StudentGetPayload<
  typeof studentWithCourseArgs
>;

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

export interface StudentImportResponse {
  message: string;
  data: StudentItem[];
  meta: {
    received: number;
    created: number;
  };
}

"use client";

import type {
  StudentFilters,
  StudentFormValues,
  StudentImportRequest,
  StudentImportResponse,
  StudentInput,
  StudentListResponse,
  StudentResponse,
} from "@/features/students/students.types";

export class StudentApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "StudentApiError";
    this.status = status;
  }
}

export async function listStudents(
  filters: StudentFilters = {},
): Promise<StudentListResponse> {
  const searchParams = new URLSearchParams();

  if (filters.courseId && filters.courseId.trim().length > 0) {
    searchParams.set("courseId", filters.courseId.trim());
  }

  const path = searchParams.size > 0
    ? `/api/students?${searchParams.toString()}`
    : "/api/students";

  return request<StudentListResponse>(path, {
    method: "GET",
  });
}

export async function createStudent(
  input: StudentInput,
): Promise<StudentResponse> {
  return request<StudentResponse>("/api/students", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export async function updateStudent(
  studentId: string,
  input: StudentInput,
): Promise<StudentResponse> {
  return request<StudentResponse>(`/api/students/${studentId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export async function importStudentsBatch(
  input: StudentImportRequest,
): Promise<StudentImportResponse> {
  return request<StudentImportResponse>("/api/students/import/excel", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export function normalizeStudentInput(
  values: StudentFormValues,
): StudentInput {
  const lastName = values.lastName.trim();
  const courseId = values.courseId.trim();

  return {
    studentCode: values.studentCode.trim().toUpperCase(),
    firstName: values.firstName.trim(),
    lastName: lastName.length > 0 ? lastName : null,
    courseId: courseId.length > 0 ? courseId : null,
  };
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
  });

  const payload = await parsePayload(response);

  if (!response.ok) {
    throw new StudentApiError(
      resolveErrorMessage(payload, response.status),
      response.status,
    );
  }

  return payload as T;
}

async function parsePayload(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = await response.text();
  return text.length > 0 ? text : null;
}

function resolveErrorMessage(payload: unknown, status: number): string {
  if (
    payload &&
    typeof payload === "object" &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }

  if (status === 401) {
    return "Tu sesión venció. Entra de nuevo para continuar.";
  }

  return "No fue posible completar esta acción.";
}

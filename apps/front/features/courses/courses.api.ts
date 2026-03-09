"use client";

import type {
  CourseInput,
  CourseListResponse,
  CourseResponse,
} from "@/features/courses/courses.types";

export class CourseApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "CourseApiError";
    this.status = status;
  }
}

export async function listCourses(): Promise<CourseListResponse> {
  return request<CourseListResponse>("/api/courses", {
    method: "GET",
  });
}

export async function createCourse(
  input: CourseInput,
): Promise<CourseResponse> {
  return request<CourseResponse>("/api/courses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(normalizeCourseInput(input)),
  });
}

export async function updateCourse(
  courseId: string,
  input: CourseInput,
): Promise<CourseResponse> {
  return request<CourseResponse>(`/api/courses/${courseId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(normalizeCourseInput(input)),
  });
}

export function normalizeCourseInput(input: CourseInput): CourseInput {
  return {
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
  };
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
  });

  const payload = await parsePayload(response);

  if (!response.ok) {
    throw new CourseApiError(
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

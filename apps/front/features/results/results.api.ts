"use client";

import type {
  GradeResultsFilters,
  GradeResultsResponse,
} from "@/features/results/results.types";

export class ResultsApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ResultsApiError";
    this.status = status;
  }
}

export async function listGradeResults(
  filters: GradeResultsFilters = {},
): Promise<GradeResultsResponse> {
  const searchParams = new URLSearchParams();

  if (filters.courseId && filters.courseId.trim().length > 0) {
    searchParams.set("courseId", filters.courseId.trim());
  }

  if (filters.examId && filters.examId.trim().length > 0) {
    searchParams.set("examId", filters.examId.trim());
  }

  const path =
    searchParams.size > 0
      ? `/api/grades/results?${searchParams.toString()}`
      : "/api/grades/results";

  return request<GradeResultsResponse>(path, {
    method: "GET",
  });
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
  });

  const payload = await parsePayload(response);

  if (!response.ok) {
    throw new ResultsApiError(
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

  return "No fue posible completar la consulta de resultados.";
}

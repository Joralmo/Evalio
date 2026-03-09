"use client";

import type {
  ExamAnswerKeyResponse,
  ExamFormValues,
  ExamInput,
  ExamListResponse,
  ExamResponse,
  ExamSheetGenerationResponse,
  SaveExamAnswerKeyInput,
} from "@/features/exams/exams.types";

export class ExamApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ExamApiError";
    this.status = status;
  }
}

export async function listExams(): Promise<ExamListResponse> {
  return request<ExamListResponse>("/api/exams", {
    method: "GET",
  });
}

export async function getExam(examId: string): Promise<ExamResponse> {
  return request<ExamResponse>(`/api/exams/${examId}`, {
    method: "GET",
  });
}

export async function createExam(input: ExamInput): Promise<ExamResponse> {
  return request<ExamResponse>("/api/exams", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export async function updateExam(
  examId: string,
  input: ExamInput,
): Promise<ExamResponse> {
  return request<ExamResponse>(`/api/exams/${examId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export async function getExamAnswerKey(
  examId: string,
): Promise<ExamAnswerKeyResponse> {
  return request<ExamAnswerKeyResponse>(`/api/exams/${examId}/answer-key`, {
    method: "GET",
  });
}

export async function saveExamAnswerKey(
  examId: string,
  input: SaveExamAnswerKeyInput,
): Promise<ExamAnswerKeyResponse> {
  return request<ExamAnswerKeyResponse>(`/api/exams/${examId}/answer-key`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export async function generateExamSheets(
  examId: string,
): Promise<ExamSheetGenerationResponse> {
  return request<ExamSheetGenerationResponse>(
    `/api/exams/${examId}/generate-sheets`,
    {
      method: "POST",
    },
  );
}

export async function downloadExamSheetsPdf(examId: string): Promise<void> {
  const response = await fetch(`/api/exams/${examId}/sheets/pdf`, {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = await parsePayload(response);

    throw new ExamApiError(
      resolveErrorMessage(payload, response.status),
      response.status,
    );
  }

  const blob = await response.blob();
  const filename = extractFilename(
    response.headers.get("content-disposition"),
    `${examId}-sheets.pdf`,
  );

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export function normalizeExamInput(values: ExamFormValues): ExamInput {
  return {
    title: values.title.trim(),
    totalQuestions: Number(values.totalQuestions),
    optionsCount: Number(values.optionsCount),
    courseId: values.courseId.trim(),
    status: values.status,
  };
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
  });

  const payload = await parsePayload(response);

  if (!response.ok) {
    throw new ExamApiError(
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

function extractFilename(
  contentDisposition: string | null,
  fallbackFilename: string,
): string {
  if (!contentDisposition) {
    return fallbackFilename;
  }

  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const filenameMatch = contentDisposition.match(/filename="([^"]+)"/i);
  if (filenameMatch?.[1]) {
    return filenameMatch[1];
  }

  return fallbackFilename;
}

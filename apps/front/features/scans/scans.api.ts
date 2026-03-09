"use client";

import type {
  ReviewHistoryResponse,
  ReviewScanInput,
  ScanDetailItem,
  ScanListResponse,
  ScanResponse,
} from "@/features/scans/scans.types";

export class ScanApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ScanApiError";
    this.status = status;
  }
}

export async function listScans(examId: string): Promise<ScanListResponse> {
  const searchParams = new URLSearchParams({
    examId,
  });

  return request<ScanListResponse>(`/api/scans?${searchParams.toString()}`, {
    method: "GET",
  });
}

export async function getScan(scanId: string): Promise<ScanResponse> {
  return request<ScanResponse>(`/api/scans/${scanId}`, {
    method: "GET",
  });
}

export async function reviewScan(
  scanId: string,
  input: ReviewScanInput,
): Promise<ScanResponse> {
  return request<ScanResponse>(`/api/scans/${scanId}/review`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export async function getScanReviewHistory(
  scanId: string,
): Promise<ReviewHistoryResponse> {
  return request<ReviewHistoryResponse>(`/api/scans/${scanId}/review-history`, {
    method: "GET",
  });
}

export function isPendingManualReview(
  scan: Pick<ScanDetailItem, "status">,
): boolean {
  return (
    scan.status === "UPLOADED" ||
    scan.status === "PROCESSING" ||
    scan.status === "NEEDS_REVIEW"
  );
}

export function buildScanImageUrl(
  imageUrl: string | null,
  apiUrl: string,
): string | null {
  if (!imageUrl || imageUrl.trim().length === 0) {
    return null;
  }

  if (/^https?:\/\//i.test(imageUrl)) {
    return imageUrl;
  }

  const normalizedPath = imageUrl.replace(/^\/+/, "");
  const normalizedApiUrl = apiUrl.replace(/\/+$/, "");
  const backendBaseUrl = normalizedApiUrl.replace(/\/api$/i, "");

  return `${backendBaseUrl}/${normalizedPath}`;
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
  });

  const payload = await parsePayload(response);

  if (!response.ok) {
    throw new ScanApiError(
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

  return "No fue posible completar la revisión.";
}

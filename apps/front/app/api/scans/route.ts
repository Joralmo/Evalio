import { getSessionToken } from "@/features/auth/server/session-token";
import type { ScanListResponse } from "@/features/scans/scans.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json(
      { message: "Tu sesión venció. Entra de nuevo para continuar." },
      { status: 401 },
    );
  }

  const backendPath = buildBackendScansPath(request);

  if (!backendPath) {
    return NextResponse.json(
      { message: "Debes elegir un examen para ver las capturas." },
      { status: 400 },
    );
  }

  try {
    const response = await apiClient<ScanListResponse>(backendPath, {
      method: "GET",
      token,
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(error, "No fue posible cargar las capturas.");
  }
}

function buildBackendScansPath(request: Request): string | null {
  const { searchParams } = new URL(request.url);
  const examId = searchParams.get("examId")?.trim();

  if (!examId) {
    return null;
  }

  const backendSearchParams = new URLSearchParams({
    examId,
  });

  return `/scans?${backendSearchParams.toString()}`;
}

function handleApiError(
  error: unknown,
  fallbackMessage: string,
): NextResponse {
  if (error instanceof ApiClientError) {
    return NextResponse.json(
      { message: error.message },
      { status: error.status },
    );
  }

  return NextResponse.json({ message: fallbackMessage }, { status: 500 });
}

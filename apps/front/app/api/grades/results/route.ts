import { getSessionToken } from "@/features/auth/server/session-token";
import type { GradeResultsResponse } from "@/features/results/results.types";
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

  const backendPath = buildBackendGradesPath(request);

  try {
    const response = await apiClient<GradeResultsResponse>(backendPath, {
      method: "GET",
      token,
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(error, "No fue posible cargar los resultados.");
  }
}

function buildBackendGradesPath(request: Request): string {
  const { searchParams } = new URL(request.url);
  const backendSearchParams = new URLSearchParams();

  const courseId = searchParams.get("courseId")?.trim();
  const examId = searchParams.get("examId")?.trim();

  if (courseId) {
    backendSearchParams.set("courseId", courseId);
  }

  if (examId) {
    backendSearchParams.set("examId", examId);
  }

  if (backendSearchParams.size === 0) {
    return "/grades/results";
  }

  return `/grades/results?${backendSearchParams.toString()}`;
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

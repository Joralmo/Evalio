import { getSessionToken } from "@/features/auth/server/session-token";
import type { ExamSheetGenerationResponse } from "@/features/exams/exams.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function POST(
  _request: Request,
  context: Readonly<RouteContext>,
) {
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json(
      { message: "Tu sesión venció. Entra de nuevo para continuar." },
      { status: 401 },
    );
  }

  const { id } = await context.params;

  try {
    const response = await apiClient<ExamSheetGenerationResponse>(
      `/exams/${id}/generate-sheets`,
      {
        method: "POST",
        token,
      },
    );

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(
      error,
      "No fue posible generar las hojas del examen.",
    );
  }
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

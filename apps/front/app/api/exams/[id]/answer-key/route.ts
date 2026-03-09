import { getSessionToken } from "@/features/auth/server/session-token";
import type {
  ExamAnswerKeyResponse,
  SaveExamAnswerKeyInput,
} from "@/features/exams/exams.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function GET(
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
    const response = await apiClient<ExamAnswerKeyResponse>(
      `/exams/${id}/answer-key`,
      {
        method: "GET",
        token,
      },
    );

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(
      error,
      "No fue posible cargar la clave de respuestas.",
    );
  }
}

export async function PUT(
  request: Request,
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

  let payload: SaveExamAnswerKeyInput;

  try {
    payload = (await request.json()) as SaveExamAnswerKeyInput;
  } catch {
    return NextResponse.json(
      { message: "Los datos de la clave de respuestas no son válidos." },
      { status: 400 },
    );
  }

  try {
    const response = await apiClient<ExamAnswerKeyResponse>(
      `/exams/${id}/answer-key`,
      {
        method: "PUT",
        token,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(
      error,
      "No fue posible guardar la clave de respuestas.",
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

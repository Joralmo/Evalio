import { getSessionToken } from "@/features/auth/server/session-token";
import type {
  StudentInput,
  StudentResponse,
} from "@/features/students/students.types";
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
    const response = await apiClient<StudentResponse>(`/students/${id}`, {
      method: "GET",
      token,
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(error, "No fue posible cargar el estudiante.");
  }
}

export async function PATCH(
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

  let payload: StudentInput;

  try {
    payload = (await request.json()) as StudentInput;
  } catch {
    return NextResponse.json(
      { message: "Los datos del estudiante no son válidos." },
      { status: 400 },
    );
  }

  try {
    const response = await apiClient<StudentResponse>(`/students/${id}`, {
      method: "PATCH",
      token,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(error, "No fue posible actualizar el estudiante.");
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

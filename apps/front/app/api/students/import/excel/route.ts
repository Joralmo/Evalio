import { getSessionToken } from "@/features/auth/server/session-token";
import type {
  StudentImportRequest,
  StudentImportResponse,
} from "@/features/students/students.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json(
      { message: "Tu sesión venció. Entra de nuevo para continuar." },
      { status: 401 },
    );
  }

  let payload: StudentImportRequest;

  try {
    payload = (await request.json()) as StudentImportRequest;
  } catch {
    return NextResponse.json(
      { message: "Los datos del archivo no son válidos." },
      { status: 400 },
    );
  }

  try {
    const response = await apiClient<StudentImportResponse>(
      "/students/import/excel",
      {
        method: "POST",
        token,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    return handleApiError(
      error,
      "No fue posible importar el lote de estudiantes.",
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

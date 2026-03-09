import { getSessionToken } from "@/features/auth/server/session-token";
import type {
  StudentInput,
  StudentListResponse,
  StudentResponse,
} from "@/features/students/students.types";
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

  const backendPath = buildBackendStudentsPath(request);

  try {
    const response = await apiClient<StudentListResponse>(backendPath, {
      method: "GET",
      token,
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(error, "No fue posible cargar los estudiantes.");
  }
}

export async function POST(request: Request) {
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json(
      { message: "Tu sesión venció. Entra de nuevo para continuar." },
      { status: 401 },
    );
  }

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
    const response = await apiClient<StudentResponse>("/students", {
      method: "POST",
      token,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    return handleApiError(error, "No fue posible crear el estudiante.");
  }
}

function buildBackendStudentsPath(request: Request): string {
  const { searchParams } = new URL(request.url);
  const courseId = searchParams.get("courseId")?.trim();

  if (!courseId) {
    return "/students";
  }

  const backendSearchParams = new URLSearchParams({
    courseId,
  });

  return `/students?${backendSearchParams.toString()}`;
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

import { getSessionToken } from "@/features/auth/server/session-token";
import type {
  CourseInput,
  CourseListResponse,
  CourseResponse,
} from "@/features/courses/courses.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { NextResponse } from "next/server";

export async function GET() {
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json(
      { message: "Tu sesión venció. Entra de nuevo para continuar." },
      { status: 401 },
    );
  }

  try {
    const response = await apiClient<CourseListResponse>("/courses", {
      method: "GET",
      token,
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(error, "No fue posible cargar los cursos.");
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

  let payload: CourseInput;

  try {
    payload = (await request.json()) as CourseInput;
  } catch {
    return NextResponse.json(
      { message: "Los datos del curso no son válidos." },
      { status: 400 },
    );
  }

  try {
    const response = await apiClient<CourseResponse>("/courses", {
      method: "POST",
      token,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    return handleApiError(error, "No fue posible crear el curso.");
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

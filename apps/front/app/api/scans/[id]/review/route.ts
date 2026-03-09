import { getSessionToken } from "@/features/auth/server/session-token";
import type { ReviewScanInput, ScanResponse } from "@/features/scans/scans.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function POST(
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

  let payload: ReviewScanInput;

  try {
    payload = (await request.json()) as ReviewScanInput;
  } catch {
    return NextResponse.json(
      { message: "Los datos de la revisión no son válidos." },
      { status: 400 },
    );
  }

  try {
    const response = await apiClient<ScanResponse>(`/scans/${id}/review`, {
      method: "POST",
      token,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return handleApiError(error, "No fue posible revisar la captura.");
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

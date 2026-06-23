import { getSessionToken } from "@/features/auth/server/session-token";
import { publicEnv } from "@/lib/env";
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

  const response = await fetch(buildBackendImageUrl(id), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return NextResponse.json(
      { message: await resolveErrorMessage(response) },
      { status: response.status },
    );
  }

  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type":
      response.headers.get("content-type") ?? "application/octet-stream",
  });

  const contentDisposition = response.headers.get("content-disposition");
  const contentLength = response.headers.get("content-length");

  if (contentDisposition) {
    headers.set("Content-Disposition", contentDisposition);
  }

  if (contentLength) {
    headers.set("Content-Length", contentLength);
  }

  return new NextResponse(response.body, {
    status: 200,
    headers,
  });
}

function buildBackendImageUrl(scanId: string): string {
  const normalizedApiUrl = publicEnv.apiUrl.replace(/\/+$/, "");

  return `${normalizedApiUrl}/scans/${encodeURIComponent(scanId)}/image`;
}

async function resolveErrorMessage(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const payload = (await response.json()) as unknown;

    if (
      payload &&
      typeof payload === "object" &&
      "message" in payload &&
      typeof payload.message === "string"
    ) {
      return payload.message;
    }
  }

  return "No fue posible cargar la imagen de la captura.";
}

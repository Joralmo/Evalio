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

  try {
    const upstreamResponse = await fetch(
      `${publicEnv.apiUrl}/exams/${id}/sheets/pdf`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      },
    );

    if (!upstreamResponse.ok) {
      const contentType = upstreamResponse.headers.get("content-type") ?? "";

      if (contentType.includes("application/json")) {
        const payload = (await upstreamResponse.json()) as {
          message?: string;
        };

        return NextResponse.json(
          {
            message:
              payload.message ??
              "No fue posible descargar el PDF de hojas OMR.",
          },
          { status: upstreamResponse.status },
        );
      }

      const payload = await upstreamResponse.text();

      return NextResponse.json(
        {
          message:
            payload.length > 0
              ? payload
              : "No fue posible descargar el PDF de hojas OMR.",
        },
        { status: upstreamResponse.status },
      );
    }

    const headers = new Headers();
    headers.set(
      "Content-Type",
      upstreamResponse.headers.get("content-type") ?? "application/pdf",
    );
    headers.set(
      "Content-Disposition",
      upstreamResponse.headers.get("content-disposition") ??
        `attachment; filename="${id}-sheets.pdf"`,
    );

    return new Response(upstreamResponse.body, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { message: "No fue posible descargar el PDF de las hojas." },
      { status: 500 },
    );
  }
}

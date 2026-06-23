import { SESSION_COOKIE_MAX_AGE, SESSION_COOKIE_NAME } from "@/features/auth/auth.constants";
import type { LoginInput, LoginResponse } from "@/features/auth/auth.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  let credentials: LoginInput;

  try {
    credentials = (await request.json()) as LoginInput;
  } catch {
    return NextResponse.json(
      { message: "Los datos ingresados no son válidos." },
      { status: 400 },
    );
  }

  try {
    const authResponse = await apiClient<LoginResponse>("/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(credentials),
    });

    const response = NextResponse.json(
      { user: authResponse.user },
      { status: 200 },
    );

    response.cookies.set(SESSION_COOKIE_NAME, authResponse.accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_COOKIE_MAX_AGE,
    });

    return response;
  } catch (error) {
    if (error instanceof ApiClientError) {
      console.error("[auth/login] Backend login request failed.", {
        email: credentials.email,
        status: error.status,
        message: error.message,
        payload: error.payload,
      });
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }

    console.error("[auth/login] Unexpected login error.", {
      email: credentials.email,
      error:
        error instanceof Error
          ? {
              name: error.name,
              message: error.message,
              stack: error.stack,
            }
          : error,
    });

    return NextResponse.json(
      { message: "No fue posible iniciar sesión en este momento." },
      { status: 500 },
    );
  }
}

import "server-only";

import type { SessionData, SessionUser } from "@/features/auth/auth.types";
import { ApiClientError, apiClient } from "@/lib/http/api-client";
import { redirect } from "next/navigation";
import { getSessionToken } from "./session-token";

export async function getSession(): Promise<SessionData | null> {
  const token = await getSessionToken();

  if (!token) {
    return null;
  }

  try {
    const user = await apiClient<SessionUser>("/auth/me", {
      method: "GET",
      token,
    });

    return {
      token,
      user,
    };
  } catch (error) {
    if (error instanceof ApiClientError) {
      return null;
    }

    return null;
  }
}

export async function requireSession(): Promise<SessionData> {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return session;
}

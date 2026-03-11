import { DashboardOverview } from "@/features/dashboard/components/dashboard-overview";
import { getSession } from "@/features/auth/server/session";
import { getSessionToken } from "@/features/auth/server/session-token";
import type { DashboardOverviewResponse } from "@/features/dashboard/dashboard.types";
import { apiClient } from "@/lib/http/api-client";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const [session, token] = await Promise.all([getSession(), getSessionToken()]);
  if (!session) {
    // redirect handled by auth layout or elsewhere
  }

  const overview = token
    ? await apiClient<DashboardOverviewResponse>("/dashboard/overview", {
        method: "GET",
        token,
      })
    : null;

  return (
    <DashboardOverview
      userFullName={session?.user.fullName ?? ""}
      overview={overview?.data ?? null}
    />
  );
}

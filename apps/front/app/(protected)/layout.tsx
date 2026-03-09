import { requireSession } from "@/features/auth/server/session";
import { DashboardShell } from "@/features/dashboard/components/dashboard-shell";

export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireSession();

  return <DashboardShell user={session.user}>{children}</DashboardShell>;
}

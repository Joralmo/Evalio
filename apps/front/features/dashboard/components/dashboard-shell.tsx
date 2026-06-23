import { LogoutButton } from "@/features/auth/components/logout-button";
import type { SessionUser } from "@/features/auth/auth.types";
import { EvalioLogo } from "@/features/branding/components/evalio-logo";
import { ThemeToggle } from "@/features/theme/components/theme-toggle";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  FileCheck,
  Home,
  Users,
} from "lucide-react";

const navigation = [
  { href: "/dashboard", label: "Inicio", icon: Home },
  { href: "/dashboard/courses", label: "Cursos", icon: BookOpen },
  { href: "/dashboard/students", label: "Estudiantes", icon: Users },
  { href: "/dashboard/exams", label: "Exámenes", icon: FileCheck },
  { href: "/dashboard/results", label: "Resultados", icon: BarChart3 },
];

export function DashboardShell({
  children,
  user,
}: Readonly<{
  children: React.ReactNode;
  user: SessionUser;
}>) {
  return (
    <div
      className="min-h-screen"
      style={{
        background:
          "linear-gradient(180deg, var(--background) 0%, color-mix(in srgb, var(--background) 90%, black 10%) 100%)",
      }}
    >
      <div className="grid min-h-screen w-full lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside
          className="border-r px-6 py-8"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--card)",
          }}
        >
          <div className="space-y-8">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <EvalioLogo size={44} priority className="rounded-[14px]" />
                <div>
                  <span
                    className="inline-flex rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em]"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    Evalio
                  </span>
                </div>
              </div>
              <div>
                <p className="text-xl font-semibold text-slate-900">Panel Evalio</p>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Gestión diaria para cursos, exámenes, hojas y
                  resultados.
                </p>
              </div>
            </div>

            <nav className="space-y-3">
              {navigation.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
                >
                  <item.icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              ))}
            </nav>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm">
              <p className="font-semibold text-slate-900">Organización activa</p>
              <p className="mt-2 text-base text-emerald-600">
                {user.organization.name}
              </p>
              <p className="mt-2 text-xs uppercase tracking-[0.2em] text-slate-500">
                {user.organization.slug}
              </p>
            </div>
          </div>
        </aside>

        <div className="flex min-h-screen flex-col">
          <header
            className="border-b py-5"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--card)",
            }}
          >
            <div className="flex flex-col gap-4 px-8 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">
                  Panel principal
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                  Operación diaria de Evalio
                </h1>
              </div>

              <div className="flex flex-col items-start gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center">
                <ThemeToggle />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {user.fullName}
                  </p>
                  <p className="text-sm text-slate-500">
                    {user.email} / {formatRole(user.role)}
                  </p>
                </div>
                <LogoutButton />
              </div>
            </div>
          </header>

          <main className="flex-1 py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}

function formatRole(role: string): string {
  switch (role) {
    case "OWNER":
      return "Responsable";
    case "ADMIN":
      return "Administración";
    case "TEACHER":
      return "Docente";
    case "REVIEWER":
      return "Revisor";
    default:
      return role;
  }
}

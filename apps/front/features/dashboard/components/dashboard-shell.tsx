import { LogoutButton } from "@/features/auth/components/logout-button";
import type { SessionUser } from "@/features/auth/auth.types";
import Link from "next/link";

const navigation = [
  { href: "/dashboard", label: "Resumen", state: "Disponible" },
  { href: "/dashboard/courses", label: "Cursos", state: "Listo" },
  { href: "/dashboard/students", label: "Estudiantes", state: "Listo" },
  { href: "/dashboard/exams", label: "Exámenes", state: "Listo" },
  { href: "/dashboard/results", label: "Resultados", state: "Listo" },
];

export function DashboardShell({
  children,
  user,
}: Readonly<{
  children: React.ReactNode;
  user: SessionUser;
}>) {
  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f8f5ef_0%,#f1ece0_100%)] text-slate-950">
      <div className="mx-auto grid min-h-screen max-w-[1600px] lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="border-r border-slate-200/80 bg-slate-950 px-6 py-8 text-slate-100">
          <div className="space-y-8">
            <div className="space-y-3">
              <span className="inline-flex rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-200">
                Evalio
              </span>
              <div>
                <p className="text-xl font-semibold">Panel Evalio</p>
                <p className="mt-1 text-sm leading-6 text-slate-400">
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
                  className="flex items-center justify-between rounded-2xl border border-white/8 bg-white/4 px-4 py-3 text-sm transition hover:border-emerald-300/30 hover:bg-white/8"
                >
                  <span>{item.label}</span>
                  <span className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
                    {item.state}
                  </span>
                </Link>
              ))}
            </nav>

            <div className="rounded-3xl border border-white/10 bg-white/6 p-5 text-sm text-slate-300">
              <p className="font-semibold text-white">Organización activa</p>
              <p className="mt-2 text-base text-emerald-200">
                {user.organization.name}
              </p>
              <p className="mt-2 text-xs uppercase tracking-[0.2em] text-slate-500">
                {user.organization.slug}
              </p>
            </div>
          </div>
        </aside>

        <div className="flex min-h-screen flex-col">
          <header className="border-b border-slate-200/80 bg-white/70 px-6 py-5 backdrop-blur sm:px-8">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                  Panel principal
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
                  Operación diaria de Evalio
                </h1>
              </div>

              <div className="flex flex-col items-start gap-3 rounded-3xl border border-slate-200 bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center">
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

          <main className="flex-1 px-6 py-8 sm:px-8">{children}</main>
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

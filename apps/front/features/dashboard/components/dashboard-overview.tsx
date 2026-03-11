import Link from "next/link";
import { AppFooter } from "./app-footer";
import type { DashboardOverviewItem } from "@/features/dashboard/dashboard.types";
import {
  FileCheck,
  Users,
  Files,
  TrendingUp,
  CheckCircle2,
  Clock,
  Plus,
} from "lucide-react";

interface DashboardOverviewProps {
  userFullName: string;
  overview: DashboardOverviewItem | null;
}

function StatCard({
  icon,
  iconBgColor,
  iconColor,
  label,
  value,
  subtext,
  subtextColor = "text-emerald-500",
  subtextIcon,
}: {
  icon: React.ReactNode;
  iconBgColor: string;
  iconColor: string;
  label: string;
  value: number | string;
  subtext?: string;
  subtextColor?: string;
  subtextIcon?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex items-start gap-4">
        <div className={`rounded-xl p-3 ${iconBgColor}`}>
          <div className={iconColor}>{icon}</div>
        </div>
        <div className="flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {label}
          </p>
          <p className="mt-1 text-3xl font-bold text-slate-900">{value}</p>
          {subtext && (
            <p className={`mt-2 flex items-center gap-1 text-sm ${subtextColor}`}>
              {subtextIcon}
              {subtext}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalizedStatus = status.toLowerCase();

  if (normalizedStatus === "draft" || normalizedStatus === "borrador") {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
        Borrador
      </span>
    );
  }

  if (normalizedStatus === "published" || normalizedStatus === "publicado") {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-600">
        Publicado
      </span>
    );
  }

  if (normalizedStatus === "closed" || normalizedStatus === "cerrado") {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-600">
        Cerrado
      </span>
    );
  }

  if (normalizedStatus === "archived" || normalizedStatus === "archivado") {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
        Archivado
      </span>
    );
  }

  if (normalizedStatus === "graded" || normalizedStatus === "calificado") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-600">
        Calificado
      </span>
    );
  }

  if (normalizedStatus === "pending" || normalizedStatus === "pendiente") {
    return (
      <span className="inline-flex items-center rounded-full border border-orange-200 bg-white px-3 py-1 text-xs font-semibold text-orange-500">
        Pendiente
      </span>
    );
  }

  if (normalizedStatus === "active" || normalizedStatus === "activo") {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-600">
        Activo
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
      {status}
    </span>
  );
}

export function DashboardOverview({
  userFullName,
  overview,
}: DashboardOverviewProps) {
  const summary = overview?.summary;
  const recentExams = overview?.recentExams ?? [];
  const examsCreatedThisWeek = summary?.examsCreatedThisWeek ?? 0;
  const readingEffectiveness = summary?.readingEffectiveness;

  const examTrendText =
    examsCreatedThisWeek === 1
      ? "1 creado esta semana"
      : `${examsCreatedThisWeek} creados esta semana`;
  const courseSubtext =
    summary && summary.activeCourses > 0
      ? summary.activeCourses === 1
        ? "1 curso con actividad"
        : `${summary.activeCourses} cursos con actividad`
      : "Sin cursos con actividad";
  const scanSubtext =
    readingEffectiveness === null
      ? summary && summary.pendingReviewScans > 0
        ? `${summary.pendingReviewScans} pendientes de revisión`
        : "Sin lecturas procesadas aún"
      : `${readingEffectiveness}% respuestas detectadas`;

  return (
    <div className="space-y-8 px-8">
      {/* Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
            Bienvenido, {userFullName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-slate-500">
            Aquí tienes el resumen de tu actividad escolar hoy.
          </p>
        </div>
        <Link
          href="/dashboard/exams"
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/30 transition hover:bg-sky-600"
        >
          <Plus className="h-4 w-4" />
          Nuevo Examen
        </Link>
      </header>

      {/* Stats Cards */}
      <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          icon={<FileCheck className="h-6 w-6" />}
          iconBgColor="bg-sky-50"
          iconColor="text-sky-500"
          label="Exámenes Activos"
          value={summary?.activeExams ?? 0}
          subtext={examTrendText}
          subtextColor="text-emerald-500"
          subtextIcon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          icon={<Users className="h-6 w-6" />}
          iconBgColor="bg-emerald-50"
          iconColor="text-emerald-500"
          label="Alumnos Registrados"
          value={summary?.registeredStudents ?? 0}
          subtext={courseSubtext}
          subtextColor="text-slate-500"
        />
        <StatCard
          icon={<Files className="h-6 w-6" />}
          iconBgColor="bg-amber-50"
          iconColor="text-amber-500"
          label="Hojas Escaneadas"
          value={summary?.scannedSheets ?? 0}
          subtext={scanSubtext}
          subtextColor={
            readingEffectiveness === null ? "text-slate-500" : "text-emerald-500"
          }
          subtextIcon={
            readingEffectiveness === null ? undefined : (
              <CheckCircle2 className="h-4 w-4" />
            )
          }
        />
      </section>

      {/* Recent Activity */}
      <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-slate-400" />
            <h2 className="text-lg font-bold text-slate-900">
              Actividad Reciente
            </h2>
          </div>
          <Link
            href="/dashboard/exams"
            className="text-sm font-medium text-sky-500 hover:text-sky-600 hover:underline"
          >
            Ver todo
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100 text-left">
                <th className="pb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Examen
                </th>
                <th className="pb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Curso
                </th>
                <th className="pb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Fecha
                </th>
                <th className="pb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Estado
                </th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {recentExams.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-8 text-center text-slate-400"
                  >
                    No hay exámenes recientes
                  </td>
                </tr>
              ) : (
                recentExams.map((exam) => (
                  <tr
                    key={exam.id}
                    className="border-b border-slate-50 last:border-0"
                  >
                    <td className="py-4">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {exam.title}
                        </p>
                        <p className="text-xs text-slate-400">
                          {exam.scanCount === 1
                            ? "1 hoja escaneada"
                            : `${exam.scanCount} hojas escaneadas`}
                        </p>
                      </div>
                    </td>
                    <td className="py-4 text-slate-600">{exam.course.name}</td>
                    <td className="py-4 text-slate-600">
                      {new Date(exam.updatedAt).toLocaleDateString("es-ES", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="py-4">
                      <StatusBadge status={exam.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <AppFooter />
    </div>
  );
}

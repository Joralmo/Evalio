"use client";

import type { GradeResultItem } from "@/features/results/results.types";

interface ResultsTableProps {
  results: GradeResultItem[];
  isLoading: boolean;
}

export function ResultsTable({
  results,
  isLoading,
}: Readonly<ResultsTableProps>) {
  if (isLoading) {
    return (
      <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
        <div className="animate-pulse p-6">
          <div className="h-5 w-40 rounded bg-slate-200" />
          <div className="mt-6 space-y-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="grid grid-cols-[1.4fr_1fr_1fr_0.7fr_0.7fr_0.9fr] gap-4 rounded-2xl bg-slate-50 px-4 py-4"
              >
                {Array.from({ length: 6 }).map((__, innerIndex) => (
                  <div
                    key={innerIndex}
                    className="h-4 rounded bg-slate-200"
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className="rounded-[2rem] border border-dashed border-slate-300 bg-white p-8 text-sm leading-6 text-slate-600 shadow-sm">
        No hay resultados disponibles para los filtros actuales.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr className="text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              <th className="px-5 py-4">Estudiante</th>
              <th className="px-5 py-4">Curso</th>
              <th className="px-5 py-4">Examen</th>
              <th className="px-5 py-4">Puntaje</th>
              <th className="px-5 py-4">%</th>
              <th className="px-5 py-4">Revisión</th>
              <th className="px-5 py-4">Hoja</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {results.map((result) => (
              <tr key={result.id} className="align-top text-slate-700">
                <td className="px-5 py-4">
                  <p className="font-semibold text-slate-950">
                    {result.student.fullName}
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-[0.16em] text-slate-500">
                    {result.student.studentCode}
                  </p>
                </td>
                <td className="px-5 py-4">
                  <p className="font-medium text-slate-900">
                    {result.course.name}
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-[0.16em] text-slate-500">
                    {result.course.code}
                  </p>
                </td>
                <td className="px-5 py-4">
                  <p className="font-medium text-slate-900">{result.exam.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDateTime(result.reviewedAt ?? result.gradedAt)}
                  </p>
                </td>
                <td className="px-5 py-4">
                  <p className="font-semibold text-slate-950">
                    {result.score} / {result.maxScore}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Aciertos: {result.correctCount} · Errores: {result.incorrectCount} · En blanco:{" "}
                    {result.blankCount}
                  </p>
                </td>
                <td className="px-5 py-4 font-semibold text-slate-950">
                  {result.percentage.toFixed(2)}%
                </td>
                <td className="px-5 py-4">
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${getReviewStatusStyles(
                      result.reviewStatus,
                    )}`}
                  >
                    {formatReviewStatus(result.reviewStatus)}
                  </span>
                </td>
                <td className="px-5 py-4">
                  <p className="font-medium text-slate-900">
                    {result.uniquePrintCode}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {result.isFinal ? "Resultado final" : "Resultado provisional"}
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatDateTime(value: string | null): string {
  if (!value) {
    return "Sin fecha";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Fecha inválida";
  }

  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatReviewStatus(status: GradeResultItem["reviewStatus"]): string {
  switch (status) {
    case "REVIEWED":
      return "Revisado";
    case "NEEDS_REVIEW":
      return "Pendiente";
    case "PENDING":
      return "En proceso";
    default:
      return status;
  }
}

function getReviewStatusStyles(status: GradeResultItem["reviewStatus"]): string {
  switch (status) {
    case "REVIEWED":
      return "bg-emerald-100 text-emerald-800";
    case "NEEDS_REVIEW":
      return "bg-amber-100 text-amber-800";
    case "PENDING":
      return "bg-slate-200 text-slate-700";
    default:
      return "bg-slate-200 text-slate-700";
  }
}

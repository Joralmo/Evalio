"use client";

import type { StudentImportPreview } from "@/features/students/students.types";

interface StudentImportPreviewModalProps {
  isOpen: boolean;
  preview: StudentImportPreview | null;
  isImporting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function StudentImportPreviewModal({
  isOpen,
  preview,
  isImporting,
  onClose,
  onConfirm,
}: Readonly<StudentImportPreviewModalProps>) {
  if (!isOpen || !preview) {
    return null;
  }

  const canConfirm = preview.validCount > 0 && preview.invalidCount === 0 && !isImporting;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-6">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl">
        <div className="border-b border-slate-200 px-6 py-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                Vista previa de importación
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
                {preview.totalCount} fila{preview.totalCount === 1 ? "" : "s"} procesada{preview.totalCount === 1 ? "" : "s"}
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
                Válidas: {preview.validCount}
              </span>
              <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-rose-800">
                Con errores: {preview.invalidCount}
              </span>
            </div>
          </div>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            Revisa los estudiantes antes de confirmar. Si hay filas con error,
            corrige el Excel y vuelve a subirlo.
          </p>
        </div>

        <div className="flex-1 overflow-auto px-6 py-5">
          <div className="overflow-hidden rounded-3xl border border-slate-200">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-slate-100 text-left text-slate-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">Fila</th>
                  <th className="px-4 py-3 font-semibold">Código</th>
                  <th className="px-4 py-3 font-semibold">Nombres</th>
                  <th className="px-4 py-3 font-semibold">Apellidos</th>
                  <th className="px-4 py-3 font-semibold">Curso</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => {
                  const isValid = row.errors.length === 0;

                  return (
                    <tr
                      key={`${row.rowNumber}-${row.studentCode}-${row.firstName}`}
                      className={isValid ? "bg-white" : "bg-rose-50/60"}
                    >
                      <td className="border-t border-slate-200 px-4 py-3 text-slate-500">
                        {row.rowNumber}
                      </td>
                      <td className="border-t border-slate-200 px-4 py-3 font-medium text-slate-900">
                        {row.studentCode || "Vacío"}
                      </td>
                      <td className="border-t border-slate-200 px-4 py-3 text-slate-700">
                        {row.firstName || "Vacío"}
                      </td>
                      <td className="border-t border-slate-200 px-4 py-3 text-slate-700">
                        {row.lastName || "-"}
                      </td>
                      <td className="border-t border-slate-200 px-4 py-3 text-slate-700">
                        {row.courseCode
                          ? row.courseName
                            ? `${row.courseName} (${row.courseCode})`
                            : row.courseCode
                          : "Sin curso"}
                      </td>
                      <td className="border-t border-slate-200 px-4 py-3">
                        {isValid ? (
                          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
                            Lista
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-rose-800">
                              Revisar
                            </span>
                            <p className="text-xs leading-5 text-rose-700">
                              {row.errors.join(" ")}
                            </p>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="border-t border-slate-200 px-6 py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              {preview.invalidCount > 0
                ? "Hay filas con error. Corrige el archivo y vuelve a cargarlo."
                : "Todo listo para crear el lote de estudiantes."}
            </p>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                disabled={isImporting}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={!canConfirm}
                className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isImporting
                  ? "Creando estudiantes..."
                  : `Confirmar ${preview.validCount} estudiante${preview.validCount === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

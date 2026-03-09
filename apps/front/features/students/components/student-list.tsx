import type { StudentItem } from "@/features/students/students.types";

interface StudentListProps {
  students: StudentItem[];
  selectedStudentId: string | null;
  isLoading: boolean;
  loadError: string | null;
  activeFilterLabel: string;
  onCreateNew: () => void;
  onRetry: () => void;
  onSelectStudent: (student: StudentItem) => void;
}

export function StudentList({
  students,
  selectedStudentId,
  isLoading,
  loadError,
  activeFilterLabel,
  onCreateNew,
  onRetry,
  onSelectStudent,
}: Readonly<StudentListProps>) {
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Estudiantes
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Registro académico básico
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Filtro activo: {activeFilterLabel}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600">
            {students.length} estudiante{students.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={onCreateNew}
            className="rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Nuevo estudiante
          </button>
        </div>
      </div>

      {loadError ? (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p>{loadError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-xl border border-rose-300 px-3 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-rose-700 transition hover:bg-rose-100"
            >
              Reintentar
            </button>
          </div>
        </div>
      ) : null}

      {isLoading && students.length === 0 ? (
        <div className="mt-6 space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="animate-pulse rounded-3xl border border-slate-200 bg-slate-50 px-5 py-4"
            >
              <div className="h-4 w-40 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-28 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-24 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : null}

      {!isLoading && students.length === 0 && !loadError ? (
        <div className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center">
          <p className="text-lg font-semibold text-slate-900">
            No hay estudiantes para este filtro.
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Crea el primer estudiante o cambia el curso seleccionado para ver
            otros registros.
          </p>
        </div>
      ) : null}

      {students.length > 0 ? (
        <div className="mt-6 space-y-3">
          {students.map((student) => {
            const isSelected = student.id === selectedStudentId;

            return (
              <button
                key={student.id}
                type="button"
                onClick={() => onSelectStudent(student)}
                className={[
                  "w-full rounded-3xl border px-5 py-4 text-left transition",
                  isSelected
                    ? "border-emerald-300 bg-emerald-50 shadow-sm"
                    : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white",
                ].join(" ")}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-lg font-semibold text-slate-950">
                      {student.fullName}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Código: {student.studentCode}
                    </p>
                    <p className="mt-3 text-sm text-slate-600">
                      {student.course
                        ? `${student.course.name} (${student.course.code})`
                        : "Sin curso asignado"}
                    </p>
                  </div>

                  <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {isSelected ? "Editando" : "Seleccionar"}
                  </span>
                </div>

                <p className="mt-4 text-xs uppercase tracking-[0.18em] text-slate-400">
                  Actualizado {formatDate(student.updatedAt)}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

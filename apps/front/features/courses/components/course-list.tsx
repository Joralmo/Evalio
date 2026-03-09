import type { CourseItem } from "@/features/courses/courses.types";

interface CourseListProps {
  courses: CourseItem[];
  selectedCourseId: string | null;
  isLoading: boolean;
  loadError: string | null;
  onCreateNew: () => void;
  onRetry: () => void;
  onSelectCourse: (course: CourseItem) => void;
}

export function CourseList({
  courses,
  selectedCourseId,
  isLoading,
  loadError,
  onCreateNew,
  onRetry,
  onSelectCourse,
}: Readonly<CourseListProps>) {
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Cursos
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Gestión académica básica
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Lista, crea y edita los cursos de tu organización.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600">
            {courses.length} curso{courses.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={onCreateNew}
            className="rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Nuevo curso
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

      {isLoading && courses.length === 0 ? (
        <div className="mt-6 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="animate-pulse rounded-3xl border border-slate-200 bg-slate-50 px-5 py-4"
            >
              <div className="h-4 w-32 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-20 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : null}

      {!isLoading && courses.length === 0 && !loadError ? (
        <div className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center">
          <p className="text-lg font-semibold text-slate-900">
            Todavía no hay cursos creados.
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Crea el primer curso para empezar a organizar estudiantes y
            exámenes.
          </p>
        </div>
      ) : null}

      {courses.length > 0 ? (
        <div className="mt-6 space-y-3">
          {courses.map((course) => {
            const isSelected = course.id === selectedCourseId;

            return (
              <button
                key={course.id}
                type="button"
                onClick={() => onSelectCourse(course)}
                className={[
                  "w-full rounded-3xl border px-5 py-4 text-left transition",
                  isSelected
                    ? "border-emerald-300 bg-emerald-50 shadow-sm"
                    : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white",
                ].join(" ")}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-lg font-semibold text-slate-950">
                      {course.name}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">{course.code}</p>
                  </div>

                  <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {isSelected ? "Editando" : "Seleccionar"}
                  </span>
                </div>

                <p className="mt-4 text-xs uppercase tracking-[0.18em] text-slate-400">
                  Actualizado {formatDate(course.updatedAt)}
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

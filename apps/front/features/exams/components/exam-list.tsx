import type { ExamItem } from "@/features/exams/exams.types";
import {
  getExamTypeLabel,
  getSimulacroTemplateLabel,
} from "@/features/exams/exam-form.utils";

interface ExamListProps {
  exams: ExamItem[];
  selectedExamId: string | null;
  isLoading: boolean;
  loadError: string | null;
  onCreateNew: () => void;
  onRetry: () => void;
  onSelectExam: (exam: ExamItem) => void;
}

export function ExamList({
  exams,
  selectedExamId,
  isLoading,
  loadError,
  onCreateNew,
  onRetry,
  onSelectExam,
}: Readonly<ExamListProps>) {
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Exámenes
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Configuración del examen
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Administra el curso, el formato y la estructura de cada evaluación.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600">
            {exams.length} examen{exams.length === 1 ? "" : "es"}
          </span>
          <button
            type="button"
            onClick={onCreateNew}
            className="rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Nuevo examen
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

      {isLoading && exams.length === 0 ? (
        <div className="mt-6 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="animate-pulse rounded-3xl border border-slate-200 bg-slate-50 px-5 py-4"
            >
              <div className="h-4 w-44 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-24 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-32 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : null}

      {!isLoading && exams.length === 0 && !loadError ? (
        <div className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center">
          <p className="text-lg font-semibold text-slate-900">
            Todavía no hay exámenes creados.
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Crea el primer examen o simulacro para empezar a organizar tus
            evaluaciones.
          </p>
        </div>
      ) : null}

      {exams.length > 0 ? (
        <div className="mt-6 space-y-3">
          {exams.map((exam) => {
            const isSelected = exam.id === selectedExamId;

            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => onSelectExam(exam)}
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
                      {exam.title}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {exam.course.name} ({exam.course.code})
                    </p>
                    <p className="mt-3 text-sm text-slate-600">
                      {getExamSummary(exam)}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Creado por {exam.createdByUser.fullName}
                    </p>
                  </div>

                  <div className="flex flex-col items-start gap-3 lg:items-end">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                      {getExamTypeLabel(exam.type)}
                    </span>
                    <span
                      className={[
                        "rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]",
                        getStatusTone(exam.status),
                      ].join(" ")}
                    >
                      {getStatusLabel(exam.status)}
                    </span>
                    <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      {isSelected ? "Editando" : "Seleccionar"}
                    </span>
                  </div>
                </div>

                <p className="mt-4 text-xs uppercase tracking-[0.18em] text-slate-400">
                  Actualizado {formatDate(exam.updatedAt)}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function getStatusLabel(status: ExamItem["status"]): string {
  switch (status) {
    case "DRAFT":
      return "Borrador";
    case "PUBLISHED":
      return "Publicado";
    case "CLOSED":
      return "Cerrado";
    case "ARCHIVED":
      return "Archivado";
    default:
      return status;
  }
}

function getStatusTone(status: ExamItem["status"]): string {
  switch (status) {
    case "DRAFT":
      return "bg-slate-200 text-slate-700";
    case "PUBLISHED":
      return "bg-emerald-100 text-emerald-800";
    case "CLOSED":
      return "bg-amber-100 text-amber-800";
    case "ARCHIVED":
      return "bg-slate-300 text-slate-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getExamSummary(exam: ExamItem): string {
  if (exam.type === "SIMULACRO_ICFES" && exam.sessionConfig) {
    return `${getSimulacroTemplateLabel(exam.templateType)} / ${exam.sessionConfig.sessions.length} sesiones / ${exam.sessionConfig.subjects.length} materias / ${exam.totalQuestions} preguntas / rango A-${String.fromCharCode(64 + exam.optionsCount)}`;
  }

  return `${exam.totalQuestions} preguntas / ${exam.optionsCount} opciones`;
}

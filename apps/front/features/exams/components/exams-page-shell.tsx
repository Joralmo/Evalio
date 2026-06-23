"use client";

import { listCourses } from "@/features/courses/courses.api";
import type { CourseItem } from "@/features/courses/courses.types";
import { CourseApiError } from "@/features/courses/courses.api";
import { ExamForm } from "@/features/exams/components/exam-form";
import { ExamList } from "@/features/exams/components/exam-list";
import {
  buildExamFormValues,
  createEmptyExamValues,
  getExamTypeLabel,
} from "@/features/exams/exam-form.utils";
import {
  createExam,
  downloadExamSheetsPdf,
  ExamApiError,
  generateExamSheets,
  listExams,
  updateExam,
} from "@/features/exams/exams.api";
import type {
  ExamInput,
  ExamItem,
} from "@/features/exams/exams.types";
import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function ExamsPageShell() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sheetActionError, setSheetActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingSheets, setIsGeneratingSheets] = useState(false);
  const [isDownloadingSheetsPdf, setIsDownloadingSheetsPdf] = useState(false);

  const selectedExam =
    exams.find((exam) => exam.id === selectedExamId) ?? null;
  const selectedExamIsSimulacro =
    selectedExam?.type === "SIMULACRO_ICFES";

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const [coursesResponse, examsResponse] = await Promise.all([
          listCourses(),
          listExams(),
        ]);

        if (cancelled) {
          return;
        }

        setCourses(coursesResponse.data);
        setExams(examsResponse.data);
      } catch (error) {
        if (cancelled) {
          return;
        }

        const message = resolveExamErrorMessage(
          error,
          router,
          "/dashboard/exams",
          "No fue posible cargar exámenes y cursos.",
        );

        if (message) {
          setLoadError(message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [router]);

  function handleCreateMode() {
    setSelectedExamId(null);
    setSubmitError(null);
    setSheetActionError(null);
    setSuccessMessage(null);
  }

  function handleSelectExam(exam: ExamItem) {
    setSelectedExamId(exam.id);
    setSubmitError(null);
    setSheetActionError(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(values: ExamInput) {
    setIsSubmitting(true);
    setSubmitError(null);
    setSheetActionError(null);
    setSuccessMessage(null);

    try {
      const response = selectedExam
        ? await updateExam(selectedExam.id, values)
        : await createExam(values);

      await loadExams(response.data.id);
      setSuccessMessage(response.message);
    } catch (error) {
      const message = resolveExamErrorMessage(
        error,
        router,
        "/dashboard/exams",
        "No fue posible guardar el examen.",
      );

      if (message) {
        setSubmitError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGenerateSheets() {
    if (!selectedExam) {
      return;
    }

    setIsGeneratingSheets(true);
    setSheetActionError(null);
    setSuccessMessage(null);

    try {
      const response = await generateExamSheets(selectedExam.id);
      setSuccessMessage(
        `${response.message} Nuevas: ${response.meta.createdCount}. Ya creadas: ${response.meta.existingCount}.`,
      );
    } catch (error) {
      const message = resolveExamErrorMessage(
        error,
        router,
        "/dashboard/exams",
        "No fue posible generar las hojas del examen.",
      );

      if (message) {
        setSheetActionError(message);
      }
    } finally {
      setIsGeneratingSheets(false);
    }
  }

  async function handleDownloadSheetsPdf() {
    if (!selectedExam) {
      return;
    }

    setIsDownloadingSheetsPdf(true);
    setSheetActionError(null);
    setSuccessMessage(null);

    try {
      await downloadExamSheetsPdf(selectedExam.id);
      setSuccessMessage("El PDF de las hojas se descargó correctamente.");
    } catch (error) {
      const message = resolveExamErrorMessage(
        error,
        router,
        "/dashboard/exams",
        "No fue posible descargar el PDF de las hojas.",
      );

      if (message) {
        setSheetActionError(message);
      }
    } finally {
      setIsDownloadingSheetsPdf(false);
    }
  }

  async function loadExams(nextSelectedExamId?: string | null) {
    setIsLoading(true);
    setLoadError(null);

    try {
      const response = await listExams();

      setExams(response.data);
      setSelectedExamId((currentSelectedExamId) => {
        const candidate =
          nextSelectedExamId === undefined
            ? currentSelectedExamId
            : nextSelectedExamId;

        if (!candidate) {
          return null;
        }

        return response.data.some((exam) => exam.id === candidate)
          ? candidate
          : null;
      });
    } catch (error) {
      const message = resolveExamErrorMessage(
        error,
        router,
        "/dashboard/exams",
        "No fue posible cargar los exámenes.",
      );

      if (message) {
        setLoadError(message);
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6 px-8">
      <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-600">
          Gestión de exámenes
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
          Gestión de Exámenes
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
          Administra exámenes estándar y simulacros por sesiones desde un mismo
          lugar.
        </p>
      </section>

      {successMessage ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <ExamList
          exams={exams}
          selectedExamId={selectedExamId}
          isLoading={isLoading}
          loadError={loadError}
          onCreateNew={handleCreateMode}
          onRetry={() => {
            void loadExams();
          }}
          onSelectExam={handleSelectExam}
        />

        <div className="space-y-4">
          {selectedExam ? (
            <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                Herramientas del examen
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {selectedExamIsSimulacro
                  ? "Este simulacro ya puede configurarse por sesiones y materias. La clave por bloques y las hojas especiales se activarán en los siguientes pasos."
                  : "Gestiona la clave de respuestas, genera las hojas por estudiante, revisa capturas y consulta las calificaciones del examen seleccionado."}
              </p>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                Formato actual:{" "}
                <span className="font-semibold text-slate-950">
                  {getExamTypeLabel(selectedExam.type)}
                </span>
              </div>

              <div className="mt-4 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  {selectedExamIsSimulacro ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex flex-1 items-center justify-center rounded-2xl bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-500"
                    >
                      Clave del simulacro: siguiente fase
                    </button>
                  ) : (
                    <Link
                      href={`/dashboard/exams/${selectedExam.id}/answer-key`}
                      className="inline-flex flex-1 items-center justify-center rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold !text-white transition hover:bg-slate-800"
                      style={{ color: "#ffffff" }}
                    >
                      Añadir respuestas al examen
                    </Link>
                  )}

                  <div className="group relative">
                    <button
                      type="button"
                      aria-label="Ayuda sobre respuestas del examen"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
                    >
                      <CircleHelp className="h-4 w-4" />
                    </button>

                    <div className="pointer-events-none absolute right-0 top-12 z-10 w-64 rounded-xl bg-slate-950 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                      Aquí puedes registrar o editar la clave de respuestas
                      correctas del examen para usarla luego en la revisión y
                      calificación de hojas.
                    </div>
                  </div>
                </div>

                <Link
                  href={`/dashboard/exams/${selectedExam.id}/scans/review`}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Revisión manual
                </Link>

                <Link
                  href={`/dashboard/results?examId=${encodeURIComponent(
                    selectedExam.id,
                  )}&courseId=${encodeURIComponent(selectedExam.courseId)}`}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Ver calificaciones
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    void handleGenerateSheets();
                  }}
                  disabled={
                    selectedExamIsSimulacro ||
                    isGeneratingSheets ||
                    isDownloadingSheetsPdf
                  }
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isGeneratingSheets
                    ? "Generando hojas..."
                    : selectedExamIsSimulacro
                      ? "Hojas del simulacro: siguiente fase"
                      : "Generar hojas"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void handleDownloadSheetsPdf();
                  }}
                  disabled={
                    selectedExamIsSimulacro ||
                    isDownloadingSheetsPdf ||
                    isGeneratingSheets
                  }
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isDownloadingSheetsPdf
                    ? "Descargando PDF..."
                    : selectedExamIsSimulacro
                      ? "PDF del simulacro: siguiente fase"
                      : "Descargar PDF"}
                </button>
              </div>

              {sheetActionError ? (
                <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {sheetActionError}
                </div>
              ) : null}
            </div>
          ) : null}

          <ExamForm
            key={selectedExam?.id ?? "new-exam"}
            mode={selectedExam ? "edit" : "create"}
            initialValues={
              selectedExam
                ? buildExamFormValues(selectedExam)
                : createEmptyExamValues()
            }
            courses={courses}
            isSubmitting={isSubmitting}
            submitError={submitError}
            onCancelEdit={handleCreateMode}
            onSubmit={handleSubmit}
          />
        </div>
      </div>
    </div>
  );
}

function resolveExamErrorMessage(
  error: unknown,
  router: ReturnType<typeof useRouter>,
  nextPath: string,
  fallbackMessage: string,
): string | null {
  if (error instanceof ExamApiError || error instanceof CourseApiError) {
    if (error.status === 401) {
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
      router.refresh();
      return null;
    }

    return error.message;
  }

  return fallbackMessage;
}

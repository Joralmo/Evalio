"use client";

import { CourseApiError, listCourses } from "@/features/courses/courses.api";
import type { CourseItem } from "@/features/courses/courses.types";
import { ExamApiError, listExams } from "@/features/exams/exams.api";
import type { ExamItem } from "@/features/exams/exams.types";
import { ResultsTable } from "@/features/results/components/results-table";
import { listGradeResults, ResultsApiError } from "@/features/results/results.api";
import type { GradeResultItem } from "@/features/results/results.types";
import {
  createRealtimeSocket,
  type GradeRealtimeEvent,
  type ScanRealtimeEvent,
} from "@/lib/realtime/realtime-client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

export function ResultsPageShell() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [results, setResults] = useState<GradeResultItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isLoadingResults, setIsLoadingResults] = useState(true);
  const [resultsReloadVersion, setResultsReloadVersion] = useState(0);
  const realtimeRefreshTimeoutRef = useRef<number | null>(null);

  const filteredExams = useMemo(() => {
    if (!selectedCourseId) {
      return exams;
    }

    return exams.filter((exam) => exam.courseId === selectedCourseId);
  }, [exams, selectedCourseId]);

  const summary = useMemo(() => {
    const total = results.length;
    const reviewedCount = results.filter(
      (result) => result.reviewStatus === "REVIEWED",
    ).length;
    const needsReviewCount = results.filter(
      (result) => result.reviewStatus === "NEEDS_REVIEW",
    ).length;
    const averagePercentage =
      total > 0
        ? Number(
            (
              results.reduce(
                (accumulator, result) => accumulator + result.percentage,
                0,
              ) / total
            ).toFixed(2),
          )
        : 0;

    return {
      total,
      reviewedCount,
      needsReviewCount,
      averagePercentage,
    };
  }, [results]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setIsBootstrapping(true);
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

        const message = resolveResultsErrorMessage(
          error,
          router,
          "/dashboard/results",
          "No fue posible cargar los cursos y exámenes.",
        );

        if (message) {
          setLoadError(message);
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    let cancelled = false;

    async function loadResults() {
      setIsLoadingResults(true);
      setLoadError(null);

      try {
        const response = await listGradeResults({
          courseId: selectedCourseId || undefined,
          examId: selectedExamId || undefined,
        });

        if (cancelled) {
          return;
        }

        setResults(response.data);
      } catch (error) {
        if (cancelled) {
          return;
        }

        const message = resolveResultsErrorMessage(
          error,
          router,
          "/dashboard/results",
          "No fue posible cargar los resultados.",
        );

        if (message) {
          setLoadError(message);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingResults(false);
        }
      }
    }

    void loadResults();

    return () => {
      cancelled = true;
    };
  }, [resultsReloadVersion, router, selectedCourseId, selectedExamId]);

  useEffect(() => {
    const socket = createRealtimeSocket();

    const scheduleResultsRefresh = (eventExamId: string) => {
      if (selectedExamId && eventExamId !== selectedExamId) {
        return;
      }

      if (realtimeRefreshTimeoutRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimeoutRef.current);
      }

      realtimeRefreshTimeoutRef.current = window.setTimeout(() => {
        setResultsReloadVersion((currentVersion) => currentVersion + 1);
        realtimeRefreshTimeoutRef.current = null;
      }, 300);
    };

    const handleScanReviewed = (event: ScanRealtimeEvent) => {
      scheduleResultsRefresh(event.examId);
    };

    const handleGradeGenerated = (event: GradeRealtimeEvent) => {
      scheduleResultsRefresh(event.examId);
    };

    socket.on("scan.reviewed", handleScanReviewed);
    socket.on("grade.generated", handleGradeGenerated);

    if (selectedExamId) {
      socket.emit("exam.subscribe", {
        examId: selectedExamId,
      });
    }

    return () => {
      if (selectedExamId) {
        socket.emit("exam.unsubscribe", {
          examId: selectedExamId,
        });
      }

      if (realtimeRefreshTimeoutRef.current !== null) {
        window.clearTimeout(realtimeRefreshTimeoutRef.current);
        realtimeRefreshTimeoutRef.current = null;
      }

      socket.off("scan.reviewed", handleScanReviewed);
      socket.off("grade.generated", handleGradeGenerated);
      socket.disconnect();
    };
  }, [selectedExamId]);

  function handleCourseChange(nextCourseId: string) {
    setSelectedCourseId(nextCourseId);

    if (
      selectedExamId &&
      !exams.some(
        (exam) =>
          exam.id === selectedExamId &&
          (nextCourseId.length === 0 || exam.courseId === nextCourseId),
      )
    ) {
      setSelectedExamId("");
    }
  }

  function handleExamChange(nextExamId: string) {
    setSelectedExamId(nextExamId);

    if (!nextExamId) {
      return;
    }

    const matchedExam = exams.find((exam) => exam.id === nextExamId);
    if (matchedExam && matchedExam.courseId !== selectedCourseId) {
      setSelectedCourseId(matchedExam.courseId);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-slate-200 bg-[linear-gradient(135deg,#fffdf8_0%,#f2efe6_100%)] px-6 py-7 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-800">
          Resultados
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
          Resultados por examen
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
          Consulta las notas finales por estudiante, el porcentaje obtenido y
          el estado de revisión.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Registros" value={String(summary.total)} />
        <SummaryCard
          label="Promedio"
          value={`${summary.averagePercentage.toFixed(2)}%`}
        />
        <SummaryCard label="Revisados" value={String(summary.reviewedCount)} />
        <SummaryCard
          label="Pendientes"
          value={String(summary.needsReviewCount)}
        />
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
              Filtros
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-950">
              Curso y examen
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedCourseId("");
              setSelectedExamId("");
            }}
            className="inline-flex rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Limpiar filtros
          </button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-semibold text-slate-700">
              Curso
            </label>
            <select
              value={selectedCourseId}
              onChange={(event) => {
                handleCourseChange(event.target.value);
              }}
              disabled={isBootstrapping}
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-50"
            >
              <option value="">Todos los cursos</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} ({course.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-700">
              Examen
            </label>
            <select
              value={selectedExamId}
              onChange={(event) => {
                handleExamChange(event.target.value);
              }}
              disabled={isBootstrapping}
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-50"
            >
              <option value="">Todos los exámenes</option>
              {filteredExams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadError ? (
          <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {loadError}
          </div>
        ) : null}
      </section>

      <ResultsTable results={results} isLoading={isLoadingResults} />
    </div>
  );
}

function SummaryCard({
  label,
  value,
}: Readonly<{
  label: string;
  value: string;
}>) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-sm font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function resolveResultsErrorMessage(
  error: unknown,
  router: ReturnType<typeof useRouter>,
  redirectPath: string,
  fallbackMessage: string,
): string | null {
  if (
    error instanceof ResultsApiError ||
    error instanceof CourseApiError ||
    error instanceof ExamApiError
  ) {
    if (error.status === 401 || error.status === 403) {
      router.replace(`/login?next=${encodeURIComponent(redirectPath)}`);
      return null;
    }

    return error.message;
  }

  return fallbackMessage;
}

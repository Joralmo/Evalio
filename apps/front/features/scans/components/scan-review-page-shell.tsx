"use client";

import { ExamApiError, getExam } from "@/features/exams/exams.api";
import type { AnswerOption, ExamItem } from "@/features/exams/exams.types";
import { ScanReviewEditor } from "@/features/scans/components/scan-review-editor";
import { ScanReviewList } from "@/features/scans/components/scan-review-list";
import {
  getScan,
  getScanReviewHistory,
  isPendingManualReview,
  listScans,
  reviewScan,
  ScanApiError,
} from "@/features/scans/scans.api";
import type {
  ReviewHistoryItem,
  ReviewScanAnswerInput,
  ScanDetailItem,
  ScanListItem,
  ScanReviewChoice,
  ScanReviewDraftAnswer,
} from "@/features/scans/scans.types";
import { listStudents, StudentApiError } from "@/features/students/students.api";
import type { StudentItem } from "@/features/students/students.types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

interface ScanReviewPageShellProps {
  examId: string;
}

export function ScanReviewPageShell({
  examId,
}: Readonly<ScanReviewPageShellProps>) {
  const router = useRouter();
  const [exam, setExam] = useState<ExamItem | null>(null);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [scans, setScans] = useState<ScanListItem[]>([]);
  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);
  const [selectedScan, setSelectedScan] = useState<ScanDetailItem | null>(null);
  const [reviewHistory, setReviewHistory] = useState<ReviewHistoryItem[]>([]);
  const [draftAnswers, setDraftAnswers] = useState<ScanReviewDraftAnswer[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [notes, setNotes] = useState("");
  const [showAllScans, setShowAllScans] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pendingCount = useMemo(
    () => scans.filter((scan) => isPendingManualReview(scan)).length,
    [scans],
  );

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setIsLoading(true);
      setLoadError(null);
      setDetailError(null);

      try {
        const examResponse = await getExam(examId);

        if (cancelled) {
          return;
        }

        const [studentsResponse, scansResponse] = await Promise.all([
          listStudents({ courseId: examResponse.data.courseId }),
          listScans(examId),
        ]);

        if (cancelled) {
          return;
        }

        const nextScans = sortScans(scansResponse.data);

        setExam(examResponse.data);
        setStudents(studentsResponse.data);
        setScans(nextScans);

        const nextSelectedScanId = pickPreferredScanId(nextScans, null);

        if (!nextSelectedScanId) {
          setSelectedScanId(null);
          setSelectedScan(null);
          setReviewHistory([]);
          setDraftAnswers([]);
          return;
        }

        await loadScanDetail(nextSelectedScanId, {
          keepMessages: true,
          clearSelectionMessages: true,
        });
      } catch (error) {
        if (cancelled) {
          return;
        }

        const message = resolveScanErrorMessage(
          error,
          router,
          `/dashboard/exams/${examId}/scans/review`,
          "No fue posible cargar la revisión manual del examen.",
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId, router]);

  async function handleRetry() {
    setSuccessMessage(null);
    setSubmitError(null);
    setDetailError(null);
    setLoadError(null);
    setIsLoading(true);

    try {
      const examResponse = await getExam(examId);
      const [studentsResponse, scansResponse] = await Promise.all([
        listStudents({ courseId: examResponse.data.courseId }),
        listScans(examId),
      ]);

      const nextScans = sortScans(scansResponse.data);

      setExam(examResponse.data);
      setStudents(studentsResponse.data);
      setScans(nextScans);

      const nextSelectedScanId = pickPreferredScanId(nextScans, selectedScanId);

      if (nextSelectedScanId) {
        await loadScanDetail(nextSelectedScanId, {
          keepMessages: true,
          clearSelectionMessages: true,
        });
      } else {
        setSelectedScanId(null);
        setSelectedScan(null);
        setReviewHistory([]);
        setDraftAnswers([]);
      }
    } catch (error) {
      const message = resolveScanErrorMessage(
        error,
        router,
        `/dashboard/exams/${examId}/scans/review`,
        "No fue posible recargar la revisión manual.",
      );

      if (message) {
        setLoadError(message);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSelectScan(scanId: string) {
    await loadScanDetail(scanId, { keepMessages: false });
  }

  async function handleSubmitReview() {
    if (!selectedScan || !exam) {
      return;
    }

    if (!selectedStudentId && !selectedScan.examSheet) {
      setSubmitError("Selecciona un estudiante antes de guardar la revisión.");
      setSuccessMessage(null);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const response = await reviewScan(selectedScan.id, {
        studentId:
          selectedStudentId.trim().length > 0 ? selectedStudentId.trim() : undefined,
        answers: draftAnswers.map((answer) =>
          mapDraftAnswerToInput(answer),
        ),
        reviewedAt: new Date().toISOString(),
        notes: notes.trim().length > 0 ? notes.trim() : undefined,
      });

      const nextDetail = response.data;
      setSelectedScanId(nextDetail.id);

      setScans((currentScans) =>
        sortScans(
          currentScans.some((scan) => scan.id === nextDetail.id)
            ? currentScans.map((scan) =>
                scan.id === nextDetail.id ? nextDetail : scan,
              )
            : [...currentScans, nextDetail],
        ),
      );

      await loadScanDetail(nextDetail.id, {
        keepMessages: true,
      });

      setSuccessMessage(response.message);
      setSubmitError(null);
      setDetailError(null);
    } catch (error) {
      const message = resolveScanErrorMessage(
        error,
        router,
        `/dashboard/exams/${examId}/scans/review`,
        "No fue posible guardar la revisión de la captura.",
      );

      if (message) {
        setSubmitError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function loadScanDetail(
    scanId: string,
    options?: {
      keepMessages?: boolean;
      clearSelectionMessages?: boolean;
    },
  ) {
    setIsLoadingDetail(true);
    setIsLoadingHistory(true);
    setDetailError(null);
    setSelectedScanId(scanId);

    if (!options?.keepMessages) {
      setSubmitError(null);
      setSuccessMessage(null);
    }

    try {
      const [scanResponse, historyResponse] = await Promise.all([
        getScan(scanId),
        getScanReviewHistory(scanId),
      ]);
      const nextScan = scanResponse.data;
      const totalQuestions = exam?.totalQuestions ?? nextScan.exam.totalQuestions ?? 0;

      setSelectedScan(nextScan);
      setReviewHistory(historyResponse.data);
      setDraftAnswers(buildDraftAnswers(nextScan, totalQuestions));
      setSelectedStudentId(nextScan.examSheet?.student.id ?? "");
      setNotes("");

      if (options?.clearSelectionMessages) {
        setSubmitError(null);
        setSuccessMessage(null);
      }
    } catch (error) {
      const message = resolveScanErrorMessage(
        error,
        router,
        `/dashboard/exams/${examId}/scans/review`,
        "No fue posible cargar el detalle de la captura.",
      );

      if (message) {
        setDetailError(message);
      }

      setReviewHistory([]);
    } finally {
      setIsLoadingDetail(false);
      setIsLoadingHistory(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white px-6 py-7 shadow-sm">
          <div className="h-4 w-32 rounded bg-slate-200" />
          <div className="mt-4 h-8 w-[28rem] max-w-full rounded bg-slate-200" />
          <div className="mt-4 h-4 w-full max-w-3xl rounded bg-slate-200" />
        </section>

        <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
          <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="h-5 w-36 rounded bg-slate-200" />
            <div className="mt-5 space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-3xl border border-slate-200 bg-slate-50 px-4 py-4"
                >
                  <div className="h-4 w-36 rounded bg-slate-200" />
                  <div className="mt-3 h-3 w-24 rounded bg-slate-200" />
                </div>
              ))}
            </div>
          </section>

          <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="h-5 w-40 rounded bg-slate-200" />
            <div className="mt-5 h-80 rounded-3xl bg-slate-200" />
          </section>
        </div>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="rounded-[2rem] border border-rose-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-700">
          Revisión no disponible
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          {loadError ?? "No fue posible resolver el examen solicitado."}
        </p>
        <Link
          href="/dashboard/exams"
          className="mt-6 inline-flex rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Volver a exámenes
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-slate-200 bg-[linear-gradient(135deg,#fffdf8_0%,#f2efe6_100%)] px-6 py-7 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-800">
              Revisión manual de capturas
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
              {exam.title}
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
              Selecciona una captura pendiente, revisa la hoja, confirma la
              asociación del estudiante y calcula el resultado final.
            </p>
          </div>

          <Link
            href="/dashboard/exams"
            className="inline-flex rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Volver a exámenes
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <TopInfoCard label="Curso" value={`${exam.course.name} (${exam.course.code})`} />
          <TopInfoCard label="Preguntas" value={String(exam.totalQuestions)} />
          <TopInfoCard label="Opciones" value={String(exam.optionsCount)} />
          <TopInfoCard label="Pendientes" value={String(pendingCount)} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <ScanReviewList
          scans={scans}
          selectedScanId={selectedScanId}
          showAll={showAllScans}
          isLoading={isLoading}
          loadError={loadError}
          onRetry={() => {
            void handleRetry();
          }}
          onSelectScan={(scanId) => {
            void handleSelectScan(scanId);
          }}
          onToggleShowAll={setShowAllScans}
        />

        {selectedScan ? (
          <div className="space-y-4">
            {detailError ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {detailError}
              </div>
            ) : null}

            <ScanReviewEditor
              scan={selectedScan}
              students={students}
              draftAnswers={draftAnswers}
              selectedStudentId={selectedStudentId}
              notes={notes}
              isLoadingDetail={isLoadingDetail}
              isLoadingHistory={isLoadingHistory}
              isSubmitting={isSubmitting}
              submitError={submitError}
              successMessage={successMessage}
              reviewHistory={reviewHistory}
              onStudentChange={setSelectedStudentId}
              onNotesChange={setNotes}
              onChoiceChange={handleChoiceChange}
              onSubmit={() => {
                void handleSubmitReview();
              }}
            />
          </div>
        ) : (
          <section className="rounded-[2rem] border border-dashed border-slate-300 bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-600">
              Sin seleccion
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">
              Elige una captura para empezar la revisión
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              Cuando haya capturas recibidas, podrás ver la imagen, seleccionar
              el estudiante y confirmar las respuestas finales.
            </p>
          </section>
        )}
      </div>
    </div>
  );

  function handleChoiceChange(questionNumber: number, choice: ScanReviewChoice) {
    setDraftAnswers((currentAnswers) =>
      currentAnswers.map((answer) =>
        answer.questionNumber === questionNumber ? { ...answer, choice } : answer,
      ),
    );
    setSubmitError(null);
    setSuccessMessage(null);
  }
}

function TopInfoCard({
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

function resolveScanErrorMessage(
  error: unknown,
  router: ReturnType<typeof useRouter>,
  redirectPath: string,
  fallbackMessage: string,
): string | null {
  if (
    error instanceof ScanApiError ||
    error instanceof ExamApiError ||
    error instanceof StudentApiError
  ) {
    if (error.status === 401 || error.status === 403) {
      router.replace(`/login?next=${encodeURIComponent(redirectPath)}`);
      return null;
    }

    return error.message;
  }

  return fallbackMessage;
}

function sortScans(scans: ScanListItem[]): ScanListItem[] {
  return [...scans].sort((left, right) => {
    const leftPending = isPendingManualReview(left) ? 0 : 1;
    const rightPending = isPendingManualReview(right) ? 0 : 1;

    if (leftPending !== rightPending) {
      return leftPending - rightPending;
    }

    const leftTime = Date.parse(left.scannedAt ?? left.createdAt);
    const rightTime = Date.parse(right.scannedAt ?? right.createdAt);

    if (Number.isNaN(leftTime) && Number.isNaN(rightTime)) {
      return 0;
    }

    if (Number.isNaN(leftTime)) {
      return 1;
    }

    if (Number.isNaN(rightTime)) {
      return -1;
    }

    return rightTime - leftTime;
  });
}

function pickPreferredScanId(
  scans: ScanListItem[],
  preferredScanId: string | null,
): string | null {
  if (preferredScanId && scans.some((scan) => scan.id === preferredScanId)) {
    return preferredScanId;
  }

  const firstPendingScan = scans.find((scan) => isPendingManualReview(scan));
  if (firstPendingScan) {
    return firstPendingScan.id;
  }

  return scans[0]?.id ?? null;
}

function buildDraftAnswers(
  scan: ScanDetailItem,
  totalQuestions: number,
): ScanReviewDraftAnswer[] {
  const answerMap = new Map(scan.answers.map((answer) => [answer.questionNumber, answer]));
  const draftAnswers: ScanReviewDraftAnswer[] = [];

  for (let questionNumber = 1; questionNumber <= totalQuestions; questionNumber += 1) {
    const storedAnswer = answerMap.get(questionNumber);

    if (!storedAnswer) {
      draftAnswers.push({
        questionNumber,
        choice: "BLANK",
      });
      continue;
    }

    if (storedAnswer.status === "DETECTED" && storedAnswer.markedOption) {
      draftAnswers.push({
        questionNumber,
        choice: storedAnswer.markedOption,
      });
      continue;
    }

    draftAnswers.push({
      questionNumber,
      choice: normalizeStatusChoice(storedAnswer.status),
    });
  }

  return draftAnswers;
}

function mapDraftAnswerToInput(
  answer: ScanReviewDraftAnswer,
): ReviewScanAnswerInput {
  if (isAnswerOption(answer.choice)) {
    return {
      questionNumber: answer.questionNumber,
      markedOption: answer.choice,
      status: "DETECTED",
    };
  }

  return {
    questionNumber: answer.questionNumber,
    status: answer.choice,
  };
}

function normalizeStatusChoice(choice: string): Exclude<ScanReviewChoice, AnswerOption> {
  if (choice === "MULTIPLE" || choice === "AMBIGUOUS") {
    return choice;
  }

  return "BLANK";
}

function isAnswerOption(choice: ScanReviewChoice): choice is AnswerOption {
  return ["A", "B", "C", "D", "E", "F", "G", "H"].includes(choice);
}

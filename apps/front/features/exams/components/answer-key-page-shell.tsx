"use client";

import {
  ExamApiError,
  getExam,
  getExamAnswerKey,
  saveExamAnswerKey,
} from "@/features/exams/exams.api";
import type {
  AnswerOption,
  ExamAnswerKeyDraftItem,
  ExamAnswerKeyEntryItem,
  ExamItem,
} from "@/features/exams/exams.types";
import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const allOptions: AnswerOption[] = ["A", "B", "C", "D", "E"];

interface AnswerKeyPageShellProps {
  examId: string;
}

export function AnswerKeyPageShell({
  examId,
}: Readonly<AnswerKeyPageShellProps>) {
  const router = useRouter();
  const [exam, setExam] = useState<ExamItem | null>(null);
  const [draft, setDraft] = useState<ExamAnswerKeyDraftItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [versionLabel, setVersionLabel] = useState<string | null>(null);
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isReloading, setIsReloading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const allowedOptions = useMemo(
    () => allOptions.slice(0, exam?.optionsCount ?? 0),
    [exam?.optionsCount],
  );

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const examResponse = await getExam(examId);

        if (cancelled) {
          return;
        }

        setExam(examResponse.data);
        await loadAnswerKey(examResponse.data, { silent: true });
      } catch (error) {
        if (cancelled) {
          return;
        }

        const message = resolveAnswerKeyError(
          error,
          router,
          `/dashboard/exams/${examId}/answer-key`,
          "No fue posible cargar el examen.",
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

  async function handleReload() {
    if (!exam) {
      return;
    }

    setIsReloading(true);
    setLoadError(null);
    setSaveError(null);
    setSuccessMessage(null);

    try {
      await loadAnswerKey(exam);
    } finally {
      setIsReloading(false);
    }
  }

  async function handleSave() {
    if (!exam) {
      return;
    }

    const validationMessage = validateDraft(draft, exam.totalQuestions);
    if (validationMessage) {
      setSaveError(validationMessage);
      setSuccessMessage(null);
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    setSuccessMessage(null);

    try {
      const response = await saveExamAnswerKey(exam.id, {
        answers: draft.map((item) => ({
          questionNumber: item.questionNumber,
          correctOption: item.correctOption as AnswerOption,
          scoreWeight: Number(item.scoreWeight),
        })),
      });

      setDraft(toDraftFromStoredAnswers(response.data.answers, exam.totalQuestions));
      setHasStoredKey(true);
      setVersionLabel(`Versión ${response.data.version}`);
      setSuccessMessage(response.message);
    } catch (error) {
      const message = resolveAnswerKeyError(
        error,
        router,
        `/dashboard/exams/${exam.id}/answer-key`,
        "No fue posible guardar las respuestas correctas.",
      );

      if (message) {
        setSaveError(message);
      }
    } finally {
      setIsSaving(false);
    }
  }

  function handleSelectOption(questionNumber: number, correctOption: AnswerOption) {
    setDraft((current) =>
      current.map((item) =>
        item.questionNumber === questionNumber
          ? { ...item, correctOption }
          : item,
      ),
    );
    setSaveError(null);
    setSuccessMessage(null);
  }

  function handleWeightChange(questionNumber: number, scoreWeight: string) {
    setDraft((current) =>
      current.map((item) =>
        item.questionNumber === questionNumber
          ? { ...item, scoreWeight }
          : item,
      ),
    );
    setSaveError(null);
    setSuccessMessage(null);
  }

  async function loadAnswerKey(
    examData: ExamItem,
    options?: { silent?: boolean },
  ) {
    try {
      const response = await getExamAnswerKey(examData.id);
      setDraft(
        toDraftFromStoredAnswers(response.data.answers, examData.totalQuestions),
      );
      setHasStoredKey(true);
      setVersionLabel(`Versión ${response.data.version}`);

      if (!options?.silent) {
        setSuccessMessage("Se recargaron las respuestas correctas guardadas.");
      }
    } catch (error) {
      if (error instanceof ExamApiError && error.status === 404) {
        setDraft(buildEmptyDraft(examData.totalQuestions));
        setHasStoredKey(false);
        setVersionLabel("Sin respuestas guardadas");

        if (!options?.silent) {
          setSuccessMessage(
            "No había respuestas correctas guardadas. Preparamos un borrador vacío.",
          );
        }

        return;
      }

      const message = resolveAnswerKeyError(
        error,
        router,
        `/dashboard/exams/${examData.id}/answer-key`,
        "No fue posible cargar las respuestas correctas.",
      );

      if (message) {
        if (options?.silent) {
          setLoadError(message);
        } else {
          setSaveError(message);
        }
      }
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white px-6 py-7 shadow-sm">
          <div className="h-4 w-28 rounded bg-slate-200" />
          <div className="mt-4 h-8 w-96 max-w-full rounded bg-slate-200" />
          <div className="mt-4 h-4 w-full max-w-3xl rounded bg-slate-200" />
        </section>

        <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="h-4 w-36 rounded bg-slate-200" />
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="rounded-3xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="h-4 w-20 rounded bg-slate-200" />
                <div className="mt-4 h-3 w-full rounded bg-slate-200" />
                <div className="mt-3 h-3 w-24 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="rounded-[2rem] border border-rose-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-700">
          Examen no disponible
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
              Respuestas correctas
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
              {exam.title}
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
              Selecciona la respuesta correcta para cada pregunta y guarda la
              configuración de respuestas en Evalio.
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
          <InfoCard label="Curso" value={`${exam.course.name} (${exam.course.code})`} />
          <InfoCard label="Preguntas" value={String(exam.totalQuestions)} />
          <InfoCard label="Opciones" value={String(exam.optionsCount)} />
          <InfoCard
            label="Estado actual"
            value={
              hasStoredKey
                ? versionLabel ?? "Respuestas guardadas"
                : "Sin respuestas guardadas"
            }
          />
        </div>
      </section>

      {loadError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {loadError}
        </div>
      ) : null}

      {successMessage ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      ) : null}

      {saveError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {saveError}
        </div>
      ) : null}

      <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
              Respuestas por pregunta
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Opciones disponibles: {allowedOptions.join(", ")}. Si necesitas,
              ajusta el puntaje de cada pregunta antes de guardar.
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              El puntaje define cuánto vale cada pregunta en la calificación
              final. Si todas valen lo mismo, déjalas en `1`.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                void handleReload();
              }}
              disabled={isReloading || isSaving}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isReloading ? "Recargando..." : "Recargar respuestas"}
            </button>
            <button
              type="button"
              onClick={() => {
                void handleSave();
              }}
              disabled={isSaving || isReloading}
              className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? "Guardando..." : "Guardar respuestas"}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {draft.map((item) => (
            <article
              key={item.questionNumber}
              className="rounded-3xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-950">
                  Pregunta {item.questionNumber}
                </h2>
                <div className="flex items-start gap-2">
                  <label className="flex flex-col items-end gap-1 text-right">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      Puntaje
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={item.scoreWeight}
                      onChange={(event) =>
                        handleWeightChange(item.questionNumber, event.target.value)
                      }
                      className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
                      aria-label={`Puntaje de la pregunta ${item.questionNumber}`}
                    />
                  </label>

                  <div className="group relative mt-1">
                    <button
                      type="button"
                      aria-label={`Ayuda sobre el puntaje de la pregunta ${item.questionNumber}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
                    >
                      <CircleHelp className="h-4 w-4" />
                    </button>

                    <div className="pointer-events-none absolute right-0 top-10 z-10 w-56 rounded-xl bg-slate-950 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                      Este valor indica cuántos puntos suma esta pregunta si la
                      respuesta es correcta.
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs uppercase tracking-[0.18em] text-slate-500">
                Respuesta correcta
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {allowedOptions.map((option) => {
                  const isSelected = item.correctOption === option;

                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() =>
                        handleSelectOption(item.questionNumber, option)
                      }
                      className={[
                        "inline-flex h-11 w-11 items-center justify-center rounded-2xl border text-sm font-semibold transition",
                        isSelected
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50",
                      ].join(" ")}
                      aria-pressed={isSelected}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function InfoCard({
  label,
  value,
}: Readonly<{
  label: string;
  value: string;
}>) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white/80 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-base font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function buildEmptyDraft(totalQuestions: number): ExamAnswerKeyDraftItem[] {
  return Array.from({ length: totalQuestions }, (_, index) => ({
    questionNumber: index + 1,
    correctOption: "",
    scoreWeight: "1",
  }));
}

function toDraftFromStoredAnswers(
  answers: ExamAnswerKeyEntryItem[],
  totalQuestions: number,
): ExamAnswerKeyDraftItem[] {
  const answersMap = new Map(
    answers.map((answer) => [answer.questionNumber, answer]),
  );

  return Array.from({ length: totalQuestions }, (_, index) => {
    const questionNumber = index + 1;
    const storedAnswer = answersMap.get(questionNumber);

    return {
      questionNumber,
      correctOption: storedAnswer?.correctOption ?? "",
      scoreWeight: String(storedAnswer?.scoreWeight ?? 1),
    };
  });
}

function validateDraft(
  draft: ExamAnswerKeyDraftItem[],
  totalQuestions: number,
): string | null {
  if (draft.length !== totalQuestions) {
    return `La clave debe contener exactamente ${totalQuestions} preguntas.`;
  }

  for (const item of draft) {
    if (!item.correctOption) {
      return `Debes seleccionar una respuesta correcta para la pregunta ${item.questionNumber}.`;
    }

    const scoreWeight = Number(item.scoreWeight);
    if (!Number.isFinite(scoreWeight) || scoreWeight < 0) {
      return `El peso de la pregunta ${item.questionNumber} debe ser un numero valido mayor o igual a 0.`;
    }
  }

  return null;
}

function resolveAnswerKeyError(
  error: unknown,
  router: ReturnType<typeof useRouter>,
  nextPath: string,
  fallbackMessage: string,
): string | null {
  if (error instanceof ExamApiError) {
    if (error.status === 401) {
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
      router.refresh();
      return null;
    }

    return error.message;
  }

  return fallbackMessage;
}

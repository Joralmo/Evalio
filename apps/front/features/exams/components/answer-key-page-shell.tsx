"use client";

import {
  type AnswerKeySectionDraftGroup,
  type AnswerKeySessionDraftGroup,
  buildAnswerKeyDraft,
  buildAnswerKeyDraftSummary,
  downloadSimulacroAnswerKeyTemplate,
  draftToSaveInput,
  parseSimulacroAnswerKeyExcel,
  updateDraftOption,
  updateDraftWeight,
  validateAnswerKeyDraft,
} from "@/features/exams/answer-key.utils";
import {
  ExamApiError,
  getExam,
  getExamAnswerKey,
  saveExamAnswerKey,
} from "@/features/exams/exams.api";
import type {
  AnswerOption,
  ExamAnswerKeyDraftItem,
  ExamItem,
} from "@/features/exams/exams.types";
import { CircleHelp, Download, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

interface AnswerKeyPageShellProps {
  examId: string;
}

export function AnswerKeyPageShell({
  examId,
}: Readonly<AnswerKeyPageShellProps>) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
  const [isImporting, setIsImporting] = useState(false);

  const isSimulacro = exam?.type === "SIMULACRO_ICFES";
  const breakdown = useMemo(
    () => buildAnswerKeyDraftSummary(draft),
    [draft],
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
          "No fue posible cargar la evaluación.",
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

    const validationMessage = validateAnswerKeyDraft(draft, exam.totalQuestions);
    if (validationMessage) {
      setSaveError(validationMessage);
      setSuccessMessage(null);
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    setSuccessMessage(null);

    try {
      const response = await saveExamAnswerKey(exam.id, draftToSaveInput(draft));

      setDraft(buildAnswerKeyDraft(exam, response.data.answers));
      setHasStoredKey(true);
      setVersionLabel(`Versión ${response.data.version}`);
      setSuccessMessage(response.message);
    } catch (error) {
      const message = resolveAnswerKeyError(
        error,
        router,
        `/dashboard/exams/${exam.id}/answer-key`,
        "No fue posible guardar la clave de respuestas.",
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
      updateDraftOption(current, questionNumber, correctOption),
    );
    setSaveError(null);
    setSuccessMessage(null);
  }

  function handleWeightChange(questionNumber: number, scoreWeight: string) {
    setDraft((current) => updateDraftWeight(current, questionNumber, scoreWeight));
    setSaveError(null);
    setSuccessMessage(null);
  }

  async function handleExcelImport(event: React.ChangeEvent<HTMLInputElement>) {
    if (!exam || !event.target.files?.[0]) {
      return;
    }

    const selectedFile = event.target.files[0];
    setIsImporting(true);
    setSaveError(null);
    setSuccessMessage(null);

    try {
      const result = await parseSimulacroAnswerKeyExcel(selectedFile, exam, draft);
      setDraft(result.importedDraft);
      setSuccessMessage(
        `Se importaron ${result.importedCount} respuestas desde el archivo.`,
      );
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "No fue posible leer el archivo de Excel.",
      );
    } finally {
      event.target.value = "";
      setIsImporting(false);
    }
  }

  function handleDownloadTemplate() {
    if (!exam) {
      return;
    }

    try {
      downloadSimulacroAnswerKeyTemplate(exam);
      setSuccessMessage("Se descargó la plantilla de Excel del simulacro.");
      setSaveError(null);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "No fue posible generar la plantilla.",
      );
    }
  }

  async function loadAnswerKey(
    examData: ExamItem,
    options?: { silent?: boolean },
  ) {
    try {
      const response = await getExamAnswerKey(examData.id);
      setDraft(buildAnswerKeyDraft(examData, response.data.answers));
      setHasStoredKey(true);
      setVersionLabel(`Versión ${response.data.version}`);

      if (!options?.silent) {
        setSuccessMessage("Se recargó la clave guardada.");
      }
    } catch (error) {
      if (error instanceof ExamApiError && error.status === 404) {
        setDraft(buildAnswerKeyDraft(examData, []));
        setHasStoredKey(false);
        setVersionLabel("Sin clave guardada");

        if (!options?.silent) {
          setSuccessMessage(
            "No había una clave guardada. Preparamos un borrador para empezar.",
          );
        }

        return;
      }

      const message = resolveAnswerKeyError(
        error,
        router,
        `/dashboard/exams/${examData.id}/answer-key`,
        "No fue posible cargar la clave de respuestas.",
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
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="rounded-[2rem] border border-rose-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-700">
          Evaluación no disponible
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          {loadError ?? "No fue posible resolver la evaluación solicitada."}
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
              Clave de respuestas
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
              {exam.title}
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
              {isSimulacro
                ? "Registra la clave agrupada por sesión y materia. La base queda lista para reportes por prueba y un puntaje global estimado."
                : "Selecciona la respuesta correcta para cada pregunta y guarda la configuración de respuestas en Evalio."}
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
          <InfoCard
            label="Formato"
            value={isSimulacro ? "Simulacro ICFES" : "Examen estándar"}
          />
          <InfoCard
            label="Estado actual"
            value={
              hasStoredKey
                ? versionLabel ?? "Clave guardada"
                : "Sin clave guardada"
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
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
              Resumen de la clave
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {isSimulacro
                ? "Revisa el peso acumulado por sesión y materia antes de guardar."
                : "Todas las preguntas usan el mismo grupo de opciones en este examen."}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            {isSimulacro ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(event) => {
                    void handleExcelImport(event);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  disabled={isImporting || isSaving || isReloading}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  Descargar plantilla
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isImporting || isSaving || isReloading}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isImporting ? (
                    "Importando..."
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      Importar Excel
                    </>
                  )}
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => {
                void handleReload();
              }}
              disabled={isReloading || isSaving || isImporting}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isReloading ? "Recargando..." : "Recargar clave"}
            </button>
            <button
              type="button"
              onClick={() => {
                void handleSave();
              }}
              disabled={isSaving || isReloading || isImporting}
              className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? "Guardando..." : "Guardar clave"}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Preguntas"
            value={String(exam.totalQuestions)}
            detail={
              isSimulacro
                ? `${breakdown.sessions.length} sesiones / ${breakdown.subjects.length} materias`
                : `${draft[0]?.allowedOptions.join(", ") ?? "A-D"}`
            }
          />
          <SummaryCard
            label="Peso total"
            value={formatWeight(breakdown.totalWeight)}
            detail="Suma del puntaje asignado a todas las preguntas"
          />
          <SummaryCard
            label="Reporte por materia"
            value={String(breakdown.subjects.length)}
            detail="Base lista para resultados por prueba"
          />
          <SummaryCard
            label="Global estimado"
            value={breakdown.estimatedGlobal.ready ? "Listo" : "Parcial"}
            detail={
              breakdown.estimatedGlobal.ready
                ? "Ya tienes las materias necesarias para la ponderación estimada."
                : `Faltan: ${formatSubjectCodes(
                    breakdown.estimatedGlobal.missingSubjectCodes,
                  )}`
            }
          />
        </div>

        {isSimulacro ? (
          <div className="mt-5 rounded-[1.75rem] border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="mt-0.5 h-5 w-5 text-slate-500" />
              <div className="text-sm leading-6 text-slate-600">
                <p className="font-semibold text-slate-900">
                  Formato de importación desde Excel
                </p>
                <p className="mt-1">
                  Usa las columnas <code>sesion</code>,{" "}
                  <code>preguntaVisible</code>, <code>materia</code>,{" "}
                  <code>respuestaCorrecta</code> y <code>puntaje</code>. La
                  plantilla que descargas ya trae una fila por cada pregunta del
                  simulacro.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {isSimulacro ? (
        <div className="space-y-6">
          {breakdown.sessions.map((session) => (
            <SimulacroSessionCard
              key={session.sessionNumber}
              session={session}
              onSelectOption={handleSelectOption}
              onWeightChange={handleWeightChange}
            />
          ))}

          <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="border-b border-slate-200 pb-5">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                Ponderación estimada
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Esta vista deja preparada la clave para reportes por materia y
                un puntaje global estimado con la ponderación tipo ICFES.
              </p>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              {breakdown.subjects.map((subject) => (
                <article
                  key={subject.subjectCode}
                  className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-semibold text-slate-950">
                        {subject.subjectName}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {subject.questionCount} preguntas / peso total{" "}
                        {formatWeight(subject.totalWeight)}
                      </p>
                    </div>

                    <span
                      className={[
                        "rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]",
                        subject.includedInEstimatedGlobal
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700",
                      ].join(" ")}
                    >
                      {subject.includedInEstimatedGlobal
                        ? `Pesa ${subject.icfesComponentWeight}`
                        : "Sin peso oficial"}
                    </span>
                  </div>

                  <p className="mt-4 text-xs uppercase tracking-[0.18em] text-slate-500">
                    Código estable: {subject.subjectCode}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="border-b border-slate-200 pb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
              Respuestas por pregunta
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Todas las preguntas usan las mismas opciones en este examen.
            </p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {draft.map((item) => (
              <QuestionCard
                key={item.questionNumber}
                item={item}
                title={`Pregunta ${item.questionNumber}`}
                subtitle={`Opciones: ${item.allowedOptions.join(", ")}`}
                onSelectOption={handleSelectOption}
                onWeightChange={handleWeightChange}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function SimulacroSessionCard({
  session,
  onSelectOption,
  onWeightChange,
}: Readonly<{
  session: AnswerKeySessionDraftGroup;
  onSelectOption: (questionNumber: number, option: AnswerOption) => void;
  onWeightChange: (questionNumber: number, weight: string) => void;
}>) {
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Sesión {session.sessionNumber}
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {session.sessionName}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {session.questionCount} preguntas / peso total{" "}
            {formatWeight(session.totalWeight)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <span className="block font-semibold text-slate-950">
            {session.sections.length} materia
            {session.sections.length === 1 ? "" : "s"}
          </span>
          <span className="mt-1 block">
            {session.sections.map((section) => section.subjectName).join(" · ")}
          </span>
        </div>
      </div>

      <div className="mt-6 space-y-5">
        {session.sections.map((section) => (
          <SimulacroSectionCard
            key={`${section.sessionNumber}-${section.sectionCode}`}
            section={section}
            onSelectOption={onSelectOption}
            onWeightChange={onWeightChange}
          />
        ))}
      </div>
    </section>
  );
}

function SimulacroSectionCard({
  section,
  onSelectOption,
  onWeightChange,
}: Readonly<{
  section: AnswerKeySectionDraftGroup;
  onSelectOption: (questionNumber: number, option: AnswerOption) => void;
  onWeightChange: (questionNumber: number, weight: string) => void;
}>) {
  return (
    <article className="rounded-[1.75rem] border border-slate-200 bg-slate-50 p-5">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-lg font-semibold text-slate-950">
            {section.subjectName}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Sesión {section.sessionNumber} / preguntas {section.displayQuestionStart}-
            {section.displayQuestionEnd}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          <span className="block font-semibold text-slate-950">
            {section.optionLabels.join(", ")}
          </span>
          <span className="mt-1 block">
            Peso total {formatWeight(section.totalWeight)}
          </span>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {section.items.map((item) => (
          <QuestionCard
            key={item.questionNumber}
            item={item}
            title={`Pregunta ${item.displayQuestionNumber}`}
            subtitle={`Opciones: ${item.allowedOptions.join(", ")} · Global ${item.questionNumber}`}
            onSelectOption={onSelectOption}
            onWeightChange={onWeightChange}
          />
        ))}
      </div>
    </article>
  );
}

function QuestionCard({
  item,
  title,
  subtitle,
  onSelectOption,
  onWeightChange,
}: Readonly<{
  item: ExamAnswerKeyDraftItem;
  title: string;
  subtitle: string;
  onSelectOption: (questionNumber: number, option: AnswerOption) => void;
  onWeightChange: (questionNumber: number, weight: string) => void;
}>) {
  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950">{title}</h3>
          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">
            {subtitle}
          </p>
        </div>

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
                onWeightChange(item.questionNumber, event.target.value)
              }
              className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
              aria-label={`Puntaje de la pregunta ${item.displayQuestionNumber}`}
            />
          </label>

          <div className="group relative mt-1">
            <button
              type="button"
              aria-label={`Ayuda sobre el puntaje de la pregunta ${item.displayQuestionNumber}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
            >
              <CircleHelp className="h-4 w-4" />
            </button>

            <div className="pointer-events-none absolute right-0 top-10 z-10 w-56 rounded-xl bg-slate-950 px-3 py-2 text-xs leading-5 text-white opacity-0 shadow-lg transition group-hover:opacity-100">
              Este valor indica cuántos puntos suma esta pregunta cuando está
              correcta.
            </div>
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs uppercase tracking-[0.18em] text-slate-500">
        Respuesta correcta
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {item.allowedOptions.map((option) => {
          const isSelected = item.correctOption === option;

          return (
            <button
              key={option}
              type="button"
              onClick={() => onSelectOption(item.questionNumber, option)}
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
  );
}

function SummaryCard({
  label,
  value,
  detail,
}: Readonly<{
  label: string;
  value: string;
  detail: string;
}>) {
  return (
    <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p>
      <p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p>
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

function formatWeight(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatSubjectCodes(subjectCodes: string[]): string {
  if (subjectCodes.length === 0) {
    return "ninguna";
  }

  return subjectCodes.join(", ");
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

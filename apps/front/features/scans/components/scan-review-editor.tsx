"use client";

import type { AnswerOption } from "@/features/exams/exams.types";
import { buildScanImageUrl } from "@/features/scans/scans.api";
import { ScanReviewHistory } from "@/features/scans/components/scan-review-history";
import type {
  ReviewHistoryItem,
  ScanDetailItem,
  ScanReviewChoice,
  ScanReviewDraftAnswer,
} from "@/features/scans/scans.types";
import type { StudentItem } from "@/features/students/students.types";
import Image from "next/image";
import { useMemo, useState } from "react";

interface ScanReviewEditorProps {
  scan: ScanDetailItem;
  students: StudentItem[];
  draftAnswers: ScanReviewDraftAnswer[];
  selectedStudentId: string;
  notes: string;
  isLoadingDetail: boolean;
  isLoadingHistory: boolean;
  isSubmitting: boolean;
  submitError: string | null;
  successMessage: string | null;
  reviewHistory: ReviewHistoryItem[];
  onStudentChange: (studentId: string) => void;
  onNotesChange: (notes: string) => void;
  onChoiceChange: (questionNumber: number, choice: ScanReviewChoice) => void;
  onSubmit: () => void;
}

const reviewStatusChoices: Array<{
  value: Exclude<ScanReviewChoice, AnswerOption>;
  label: string;
}> = [
  { value: "BLANK", label: "En blanco" },
  { value: "MULTIPLE", label: "Múltiple" },
  { value: "AMBIGUOUS", label: "Ambigua" },
];

export function ScanReviewEditor({
  scan,
  students,
  draftAnswers,
  selectedStudentId,
  notes,
  isLoadingDetail,
  isLoadingHistory,
  isSubmitting,
  submitError,
  successMessage,
  reviewHistory,
  onStudentChange,
  onNotesChange,
  onChoiceChange,
  onSubmit,
}: Readonly<ScanReviewEditorProps>) {
  const [hasImageError, setHasImageError] = useState(false);

  const imageSrc = useMemo(
    () => buildScanImageUrl(scan.imageUrl, scan.id),
    [scan.id, scan.imageUrl],
  );

  const allowedOptions = useMemo(() => {
    return draftAnswers.reduce<Record<number, AnswerOption[]>>(
      (accumulator, answer) => {
        accumulator[answer.questionNumber] = resolveAllowedOptionsForQuestion(
          scan,
          answer.questionNumber,
        );
        return accumulator;
      },
      {},
    );
  }, [draftAnswers, scan]);

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Revisión manual
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {scan.fileName ?? `Captura ${scan.id.slice(0, 8)}`}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Ajusta la asociación del estudiante si hace falta, registra las
            respuestas finales y vuelve a calcular el resultado.
          </p>
        </div>

        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting || isLoadingDetail}
          className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Calculando resultado..." : "Guardar revisión"}
        </button>
      </div>

      {successMessage ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      ) : null}

      {submitError ? (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {submitError}
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-900">
              Imagen de la captura
            </p>

            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {imageSrc && !hasImageError ? (
                <Image
                  src={imageSrc}
                  alt={`Captura ${scan.id}`}
                  width={1400}
                  height={2000}
                  unoptimized
                  className="h-[420px] w-full object-contain bg-slate-100"
                  onError={() => {
                    setHasImageError(true);
                  }}
                />
              ) : (
                <div className="flex h-[420px] items-center justify-center px-6 text-center text-sm leading-6 text-slate-500">
                  No fue posible mostrar la imagen. Revisa si el archivo sigue
                  disponible.
                </div>
              )}
            </div>

            {scan.imageUrl ? (
              <p className="mt-3 break-all text-xs text-slate-500">
                {scan.imageUrl}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <InfoCard label="Estado de la captura" value={formatStatusLabel(scan.status)} />
            <InfoCard
              label="Escaneado por"
              value={scan.scannedBy?.fullName ?? "No registrado"}
            />
            <InfoCard
              label="Fecha de escaneo"
              value={formatDateTime(scan.scannedAt) ?? "No registrada"}
            />
            <InfoCard
              label="Dispositivo"
              value={scan.deviceInfo ?? "No registrado"}
            />
          </div>

          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm font-semibold text-slate-900">
              Asociación de hoja
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Si la hoja ya está identificada, la verás aquí. Si no, selecciona
              el estudiante para asociarla correctamente.
            </p>

            {scan.examSheet ? (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                <p className="font-semibold text-slate-950">
                  Hoja actual: {scan.examSheet.uniquePrintCode}
                </p>
                <p className="mt-1">
                  {scan.examSheet.student.firstName}{" "}
                  {scan.examSheet.student.lastName ?? ""} /{" "}
                  {scan.examSheet.student.studentCode}
                </p>
              </div>
            ) : null}

            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Estudiante
            </label>
            <select
              value={selectedStudentId}
              onChange={(event) => {
                onStudentChange(event.target.value);
              }}
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500"
            >
              <option value="">Selecciona un estudiante</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.studentCode} - {student.fullName}
                </option>
              ))}
            </select>

            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Notas de revisión
            </label>
            <textarea
              value={notes}
              onChange={(event) => {
                onNotesChange(event.target.value);
              }}
              rows={4}
              className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500"
              placeholder="Observaciones de la revisión manual."
            />
          </div>

          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm font-semibold text-slate-900">
              Resultado final
            </p>

            {scan.grade ? (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <InfoCard
                  label="Puntaje"
                  value={`${scan.grade.score} / ${scan.grade.maxScore}`}
                />
                <InfoCard
                  label="Estado final"
                  value={scan.grade.isFinal ? "Final" : "Provisional"}
                />
                <InfoCard
                  label="Correctas"
                  value={String(scan.grade.correctCount)}
                />
                <InfoCard
                  label="Incorrectas"
                  value={String(scan.grade.incorrectCount)}
                />
                <InfoCard
                  label="En blanco"
                  value={String(scan.grade.blankCount)}
                />
                <InfoCard
                  label="Calificada"
                  value={formatDateTime(scan.grade.gradedAt) ?? "No disponible"}
                />
              </div>
            ) : (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Todavía no hay un resultado final para esta captura. Guarda la
                revisión para calcularlo.
              </p>
            )}
          </div>

          <ScanReviewHistory
            history={reviewHistory}
            isLoading={isLoadingHistory}
          />
        </div>

        <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Respuestas finales
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Selecciona una opcion o marca el estado especial de cada
                pregunta.
              </p>
            </div>
            <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
              {scan.exam.totalQuestions ?? draftAnswers.length} preguntas
            </p>
          </div>

          {isLoadingDetail ? (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="animate-pulse rounded-3xl border border-slate-200 bg-white p-4"
                >
                  <div className="h-4 w-20 rounded bg-slate-200" />
                  <div className="mt-4 h-10 rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {draftAnswers.map((answer) => {
                const presentation = resolveQuestionPresentation(
                  scan,
                  answer.questionNumber,
                );

                return (
                  <div
                    key={answer.questionNumber}
                    className="rounded-3xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-950">
                          {presentation.title}
                        </p>
                        {presentation.subtitle ? (
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">
                            {presentation.subtitle}
                          </p>
                        ) : null}
                      </div>
                      <span className="text-xs uppercase tracking-[0.18em] text-slate-500">
                        {formatChoiceLabel(answer.choice)}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {(
                        allowedOptions[answer.questionNumber] ?? [
                          "A",
                          "B",
                          "C",
                          "D",
                        ]
                      ).map((option) => (
                        <ChoiceButton
                          key={option}
                          label={option}
                          isActive={answer.choice === option}
                          onClick={() => {
                            onChoiceChange(answer.questionNumber, option);
                          }}
                        />
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {reviewStatusChoices.map((choice) => (
                        <ChoiceButton
                          key={choice.value}
                          label={choice.label}
                          isActive={answer.choice === choice.value}
                          onClick={() => {
                            onChoiceChange(answer.questionNumber, choice.value);
                          }}
                          compact
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ChoiceButton({
  label,
  isActive,
  onClick,
  compact = false,
}: Readonly<{
  label: string;
  isActive: boolean;
  onClick: () => void;
  compact?: boolean;
}>) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border px-3 py-2 text-sm font-semibold transition ${
        compact ? "min-w-[92px]" : "min-w-[48px]"
      } ${
        isActive
          ? "border-emerald-500 bg-emerald-100 text-emerald-900"
          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {label}
    </button>
  );
}

function resolveAllowedOptionsForQuestion(
  scan: ScanDetailItem,
  questionNumber: number,
): AnswerOption[] {
  const allOptions: AnswerOption[] = [
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
  ];

  const sessionConfig = scan.exam.sessionConfig;
  if (sessionConfig?.sessions?.length) {
    for (const session of sessionConfig.sessions) {
      for (const section of session.sections) {
        if (
          questionNumber >= section.questionStart &&
          questionNumber <= section.questionEnd &&
          section.optionLabels.length > 0
        ) {
          return [...section.optionLabels];
        }
      }
    }
  }

  const optionsCount = scan.exam.optionsCount ?? 4;
  return allOptions.slice(0, optionsCount);
}

function resolveQuestionPresentation(
  scan: ScanDetailItem,
  questionNumber: number,
): {
  title: string;
  subtitle: string | null;
} {
  const sessionConfig = scan.exam.sessionConfig;
  if (sessionConfig?.sessions?.length) {
    for (const session of sessionConfig.sessions) {
      for (const section of session.sections) {
        if (
          questionNumber >= section.questionStart &&
          questionNumber <= section.questionEnd
        ) {
          const displayQuestionNumber =
            section.displayQuestionStart +
            (questionNumber - section.questionStart);

          return {
            title: `Sesión ${session.sessionNumber} · Pregunta ${displayQuestionNumber}`,
            subtitle: section.name,
          };
        }
      }
    }
  }

  return {
    title: `Pregunta ${questionNumber}`,
    subtitle: null,
  };
}

function InfoCard({
  label,
  value,
}: Readonly<{
  label: string;
  value: string;
}>) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-sm font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function formatDateTime(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatStatusLabel(status: ScanDetailItem["status"]): string {
  switch (status) {
    case "UPLOADED":
      return "Subido";
    case "PROCESSING":
      return "Procesando";
    case "NEEDS_REVIEW":
      return "Necesita revisión";
    case "REVIEWED":
      return "Revisado";
    case "GRADED":
      return "Calificado";
    case "FAILED":
      return "Fallido";
    default:
      return status;
  }
}

function formatChoiceLabel(choice: ScanReviewChoice): string {
  switch (choice) {
    case "BLANK":
      return "En blanco";
    case "MULTIPLE":
      return "Múltiple";
    case "AMBIGUOUS":
      return "Ambigua";
    default:
      return choice;
  }
}

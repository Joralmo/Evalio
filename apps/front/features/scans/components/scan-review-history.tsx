"use client";

import type { ReviewHistoryItem } from "@/features/scans/scans.types";

interface ScanReviewHistoryProps {
  history: ReviewHistoryItem[];
  isLoading: boolean;
}

export function ScanReviewHistory({
  history,
  isLoading,
}: Readonly<ScanReviewHistoryProps>) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Historial de revisión
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Registro de quién corrigió qué cambios sobre esta captura.
          </p>
        </div>
        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
          {history.length} eventos
        </p>
      </div>

      {isLoading ? (
        <div className="mt-5 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="animate-pulse rounded-3xl border border-slate-200 bg-white p-4"
            >
              <div className="h-4 w-40 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-60 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-full rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : history.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-5 text-sm leading-6 text-slate-600">
          Todavía no hay cambios registrados para esta captura.
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {history.map((item) => (
            <article
              key={item.id}
              className="rounded-3xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-950">
                    {formatActionLabel(item)}
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">
                    {item.performedBy.fullName} · {item.performedBy.email}
                  </p>
                </div>

                <p className="text-xs text-slate-500">
                  {formatDateTime(item.createdAt) ?? "Fecha no disponible"}
                </p>
              </div>

              {buildActionSummary(item) ? (
                <p className="mt-3 text-sm leading-6 text-slate-700">
                  {buildActionSummary(item)}
                </p>
              ) : null}

              {item.notes ? (
                <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {item.notes}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function formatActionLabel(item: ReviewHistoryItem): string {
  const questionLabel =
    item.questionNumber !== null ? `Pregunta ${item.questionNumber}` : null;

  switch (item.actionType) {
    case "ANSWER_OVERRIDE":
      return questionLabel
        ? `${questionLabel}: respuesta corregida`
        : "Respuestas o asociación corregidas";
    case "ANSWER_CONFIRMED":
      return questionLabel
        ? `${questionLabel}: respuesta confirmada`
        : "Respuesta confirmada";
    case "GRADE_RECALCULATED":
      return "Nota recalculada";
    case "GRADE_CONFIRMED":
      return "Nota confirmada";
    case "SCAN_ACCEPTED":
      return "Revisión aplicada";
    case "SCAN_REJECTED":
      return "Captura descartada";
    case "SHEET_FLAGGED":
      return "Captura marcada para revisión";
    case "NOTE_ADDED":
      return "Nota de revisión";
    default:
      return item.actionType;
  }
}

function buildActionSummary(item: ReviewHistoryItem): string | null {
  if (item.actionType === "ANSWER_OVERRIDE" && item.questionNumber !== null) {
    const previousValue = readAnswerValue(item.previousValue);
    const nextValue = readAnswerValue(item.newValue);

    if (previousValue || nextValue) {
      return `${previousValue ?? "Sin registro"} -> ${nextValue ?? "Sin registro"}`;
    }
  }

  if (item.actionType === "ANSWER_OVERRIDE") {
    const newValue = asRecord(item.newValue);
    const changedCount = readNumber(newValue, "totalRecordedAnswerChanges");
    const examSheetId = readString(newValue, "examSheetId");
    const studentId = readString(newValue, "studentId");

    if (changedCount !== null) {
      return `Se actualizó la asociación de la captura y se registraron ${changedCount} cambios de respuesta.`;
    }

    if (examSheetId || studentId) {
      return "Se actualizó manualmente la asociación de la captura a una hoja o estudiante.";
    }
  }

  if (item.actionType === "GRADE_RECALCULATED") {
    const previousValue = asRecord(item.previousValue);
    const newValue = asRecord(item.newValue);
    const previousScore = readScore(previousValue);
    const nextScore = readScore(newValue);

    if (previousScore || nextScore) {
      return `${previousScore ?? "Sin nota previa"} -> ${nextScore ?? "Sin nota actual"}`;
    }

    return "Evalio volvió a calcular el resultado final con base en la clave de respuestas.";
  }

  if (item.actionType === "SHEET_FLAGGED") {
    return "Se detectó un posible duplicado o conflicto y la captura quedó apartada para revisión manual.";
  }

  if (item.actionType === "SCAN_ACCEPTED") {
    return "La captura fue validada y quedó lista para generar o conservar el resultado final.";
  }

  if (item.actionType === "SCAN_REJECTED") {
    return "La captura fue descartada manualmente.";
  }

  if (item.actionType === "NOTE_ADDED") {
    return "Se agregó una observación al historial.";
  }

  return null;
}

function readAnswerValue(value: unknown): string | null {
  const record = asRecord(value);

  if (!record) {
    return null;
  }

  const markedOption = readString(record, "markedOption");
  const status = readString(record, "status");

  if (status === "DETECTED" && markedOption) {
    return markedOption;
  }

  if (status === "BLANK") {
    return "En blanco";
  }

  if (status === "MULTIPLE") {
    return "Múltiple";
  }

  if (status === "AMBIGUOUS") {
    return "Ambigua";
  }

  if (markedOption) {
    return markedOption;
  }

  return null;
}

function readScore(value: Record<string, unknown> | null): string | null {
  if (!value) {
    return null;
  }

  const score = readString(value, "score");
  const maxScore = readString(value, "maxScore");

  if (!score || !maxScore) {
    return null;
  }

  return `${score} / ${maxScore}`;
}

function readString(
  value: Record<string, unknown> | null,
  key: string,
): string | null {
  if (!value) {
    return null;
  }

  const candidate = value[key];
  return typeof candidate === "string" && candidate.trim().length > 0
    ? candidate
    : null;
}

function readNumber(
  value: Record<string, unknown> | null,
  key: string,
): number | null {
  if (!value) {
    return null;
  }

  const candidate = value[key];
  return typeof candidate === "number" && Number.isFinite(candidate)
    ? candidate
    : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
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

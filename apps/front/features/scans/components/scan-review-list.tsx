"use client";

import { isPendingManualReview } from "@/features/scans/scans.api";
import type { ScanListItem } from "@/features/scans/scans.types";

interface ScanReviewListProps {
  scans: ScanListItem[];
  selectedScanId: string | null;
  showAll: boolean;
  isLoading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onSelectScan: (scanId: string) => void;
  onToggleShowAll: (value: boolean) => void;
}

export function ScanReviewList({
  scans,
  selectedScanId,
  showAll,
  isLoading,
  loadError,
  onRetry,
  onSelectScan,
  onToggleShowAll,
}: Readonly<ScanReviewListProps>) {
  const pendingCount = scans.filter((scan) => isPendingManualReview(scan)).length;
  const visibleScans = showAll
    ? scans
    : scans.filter((scan) => isPendingManualReview(scan));

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Cola de revisión
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-950">
            Capturas del examen
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Pendientes: {pendingCount}. Total cargados: {scans.length}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onToggleShowAll(false);
            }}
            className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
              !showAll
                ? "bg-slate-950 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Pendientes
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleShowAll(true);
            }}
            className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
              showAll
                ? "bg-slate-950 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Todos
          </button>
        </div>
      </div>

      {loadError ? (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <p>{loadError}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex rounded-xl border border-rose-300 px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="mt-5 space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="animate-pulse rounded-3xl border border-slate-200 bg-slate-50 px-4 py-4"
            >
              <div className="h-4 w-36 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-20 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-44 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : null}

      {!isLoading && visibleScans.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-sm leading-6 text-slate-600">
          {showAll
            ? "Todavía no hay capturas para este examen."
            : "No hay capturas pendientes de revisión para este examen."}
        </div>
      ) : null}

      {!isLoading && visibleScans.length > 0 ? (
        <div className="mt-5 space-y-3">
          {visibleScans.map((scan) => {
            const isSelected = scan.id === selectedScanId;
            const associationLabel = scan.examSheet
              ? `${scan.examSheet.student.firstName} ${scan.examSheet.student.lastName ?? ""}`.trim()
              : "Sin estudiante asociado";

            return (
              <button
                key={scan.id}
                type="button"
                onClick={() => {
                  onSelectScan(scan.id);
                }}
                className={`block w-full rounded-3xl border px-4 py-4 text-left transition ${
                  isSelected
                    ? "border-emerald-400 bg-emerald-50"
                    : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-950">
                      {scan.fileName ?? `Captura ${scan.id.slice(0, 8)}`}
                    </p>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">
                      {formatScanDate(scan.scannedAt)}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] ${getStatusStyles(
                      scan.status,
                    )}`}
                  >
                    {formatStatusLabel(scan.status)}
                  </span>
                </div>

                <p className="mt-3 text-sm text-slate-700">{associationLabel}</p>

                {scan.examSheet ? (
                  <p className="mt-2 text-xs uppercase tracking-[0.16em] text-slate-500">
                    Hoja {scan.examSheet.uniquePrintCode}
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function formatScanDate(value: string | null): string {
  if (!value) {
    return "Sin fecha";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Fecha inválida";
  }

  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatStatusLabel(status: ScanListItem["status"]): string {
  switch (status) {
    case "UPLOADED":
      return "Subido";
    case "PROCESSING":
      return "Procesando";
    case "NEEDS_REVIEW":
      return "Revisión";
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

function getStatusStyles(status: ScanListItem["status"]): string {
  switch (status) {
    case "GRADED":
      return "bg-emerald-100 text-emerald-800";
    case "FAILED":
      return "bg-rose-100 text-rose-700";
    case "PROCESSING":
      return "bg-sky-100 text-sky-800";
    case "NEEDS_REVIEW":
      return "bg-amber-100 text-amber-800";
    case "REVIEWED":
      return "bg-violet-100 text-violet-800";
    default:
      return "bg-slate-200 text-slate-700";
  }
}

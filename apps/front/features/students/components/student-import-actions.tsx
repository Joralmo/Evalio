"use client";

import { useRef } from "react";

interface StudentImportActionsProps {
  isParsingFile: boolean;
  isImporting: boolean;
  importError: string | null;
  onDownloadTemplate: () => void;
  onSelectFile: (file: File) => void;
}

export function StudentImportActions({
  isParsingFile,
  isImporting,
  importError,
  onDownloadTemplate,
  onSelectFile,
}: Readonly<StudentImportActionsProps>) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (file) {
      onSelectFile(file);
    }

    event.target.value = "";
  }

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Carga por Excel
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Descarga la plantilla, pega los estudiantes y sube el archivo para
            revisar la vista previa antes de crear el lote.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onDownloadTemplate}
            disabled={isParsingFile || isImporting}
            className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Descargar plantilla
          </button>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isParsingFile || isImporting}
            className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isParsingFile ? "Procesando archivo..." : "Cargar archivo"}
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={handleFileChange}
        />

        {importError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {importError}
          </div>
        ) : null}
      </div>
    </section>
  );
}

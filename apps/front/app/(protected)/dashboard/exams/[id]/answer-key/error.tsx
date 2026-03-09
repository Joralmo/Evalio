"use client";

export default function ExamAnswerKeyError({
  error,
  reset,
}: Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>) {
  return (
    <div className="rounded-[2rem] border border-rose-200 bg-white p-8 shadow-sm">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-700">
        Error de clave de respuestas
      </p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">
        No fue posible cargar esta vista.
      </h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {error.message ||
          "Ocurrió un problema inesperado al mostrar la clave de respuestas."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
      >
        Reintentar
      </button>
    </div>
  );
}

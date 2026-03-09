export default function ExamScanReviewLoading() {
  return (
    <div className="space-y-6">
      <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white px-6 py-7 shadow-sm">
        <div className="h-4 w-40 rounded bg-slate-200" />
        <div className="mt-4 h-8 w-[28rem] max-w-full rounded bg-slate-200" />
        <div className="mt-4 h-4 w-full max-w-3xl rounded bg-slate-200" />
      </section>

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="h-5 w-32 rounded bg-slate-200" />
          <div className="mt-5 space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="rounded-3xl border border-slate-200 bg-slate-50 px-4 py-4"
              >
                <div className="h-4 w-40 rounded bg-slate-200" />
                <div className="mt-3 h-3 w-28 rounded bg-slate-200" />
                <div className="mt-3 h-3 w-44 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        </section>

        <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="h-5 w-36 rounded bg-slate-200" />
          <div className="mt-5 h-80 rounded-3xl bg-slate-200" />
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-24 rounded-3xl bg-slate-200" />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

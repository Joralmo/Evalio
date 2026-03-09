export default function ResultsLoading() {
  return (
    <div className="space-y-6">
      <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white px-6 py-7 shadow-sm">
        <div className="h-4 w-32 rounded bg-slate-200" />
        <div className="mt-4 h-8 w-96 max-w-full rounded bg-slate-200" />
        <div className="mt-4 h-4 w-full max-w-3xl rounded bg-slate-200" />
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="animate-pulse rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm"
          >
            <div className="h-3 w-20 rounded bg-slate-200" />
            <div className="mt-3 h-5 w-24 rounded bg-slate-200" />
          </div>
        ))}
      </section>

      <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="h-5 w-32 rounded bg-slate-200" />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="h-12 rounded-2xl bg-slate-200" />
          <div className="h-12 rounded-2xl bg-slate-200" />
        </div>
      </section>

      <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
        <div className="h-5 w-40 rounded bg-slate-200" />
        <div className="mt-6 space-y-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-12 rounded-2xl bg-slate-200" />
          ))}
        </div>
      </section>
    </div>
  );
}

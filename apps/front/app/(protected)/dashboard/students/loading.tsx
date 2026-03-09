export default function StudentsLoading() {
  return (
    <div className="space-y-6">
      <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white px-6 py-7 shadow-sm">
        <div className="h-4 w-32 rounded bg-slate-200" />
        <div className="mt-4 h-8 w-96 max-w-full rounded bg-slate-200" />
        <div className="mt-4 h-4 w-full max-w-3xl rounded bg-slate-200" />
      </section>

      <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
        <div className="h-4 w-20 rounded bg-slate-200" />
        <div className="mt-4 h-12 w-full rounded-2xl bg-slate-200" />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="h-6 w-44 rounded bg-slate-200" />
          <div className="mt-6 space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="rounded-3xl border border-slate-200 bg-slate-50 px-5 py-4"
              >
                <div className="h-4 w-40 rounded bg-slate-200" />
                <div className="mt-3 h-3 w-28 rounded bg-slate-200" />
                <div className="mt-3 h-3 w-24 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        </section>

        <section className="animate-pulse rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
          <div className="h-6 w-40 rounded bg-slate-200" />
          <div className="mt-6 space-y-4">
            <div className="h-12 rounded-2xl bg-slate-200" />
            <div className="h-12 rounded-2xl bg-slate-200" />
            <div className="h-12 rounded-2xl bg-slate-200" />
            <div className="h-12 rounded-2xl bg-slate-200" />
          </div>
        </section>
      </div>
    </div>
  );
}

export default function ExamAnswerKeyLoading() {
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

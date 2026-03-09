import { publicEnv } from "@/lib/env";

const statusCards = [
  {
    title: "Acceso",
    state: "Activa",
    description: "Ingreso seguro y acceso protegido al panel.",
  },
  {
    title: "Panel base",
    state: "Listo",
    description: "Estructura clara para seguir creciendo por secciones.",
  },
  {
    title: "Operación general",
    state: "En curso",
    description:
      "Cursos, estudiantes, exámenes, claves y hojas ya tienen una base funcional.",
  },
];

const workstreams = [
  {
    title: "Cursos",
    description: "Administrar grupos académicos y asociar exámenes.",
  },
  {
    title: "Estudiantes",
    description: "Cargar listados, revisar asignación por curso y preparar hojas.",
  },
  {
    title: "Exámenes",
    description: "Definir estructura, respuestas correctas y generar hojas.",
  },
  {
    title: "Resultados",
    description: "Consolidar estados de captura, resultados y revisión manual.",
  },
];

export function DashboardOverview() {
  return (
    <div className="space-y-8">
      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <article className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-800">
            Estado del proyecto
          </p>
          <h2 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-slate-950">
            Base del panel lista para gestionar el flujo académico.
          </h2>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600">
            Esta parte web ya separa el acceso, la navegación protegida y las
            vistas principales. El siguiente paso natural es seguir conectando
            datos reales para cursos, estudiantes y exámenes.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {statusCards.map((card) => (
              <article
                key={card.title}
                className="rounded-3xl border border-slate-200 bg-slate-50 p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-lg font-semibold text-slate-900">
                    {card.title}
                  </h3>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-800">
                    {card.state}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {card.description}
                </p>
              </article>
            ))}
          </div>
        </article>

        <article className="rounded-[2rem] border border-slate-200 bg-slate-950 p-8 text-slate-50 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-200">
            Conexión
          </p>
          <p className="mt-3 text-2xl font-semibold">Acceso centralizado a los datos</p>
          <p className="mt-4 text-sm leading-7 text-slate-300">
            El panel usa la dirección configurada para conectarse al entorno
            actual.
          </p>

          <div className="mt-6 rounded-3xl border border-white/10 bg-white/6 p-5">
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
              Dirección actual
            </p>
            <p className="mt-2 break-all text-sm font-medium text-emerald-200">
              {publicEnv.apiUrl}
            </p>
          </div>
        </article>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <article className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-800">
            Flujo operativo
          </p>
          <div className="mt-6 space-y-4">
            {workstreams.map((workstream, index) => (
              <div
                key={workstream.title}
                className="flex gap-4 rounded-3xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-white">
                  {index + 1}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {workstream.title}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {workstream.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-[2rem] border border-slate-200 bg-[linear-gradient(135deg,#fffdf8_0%,#f2efe6_100%)] p-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-800">
            Siguiente paso
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-5">
              <h3 className="text-lg font-semibold text-slate-900">
                Vistas por sección
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Seguir ampliando cursos, estudiantes y exámenes sobre la misma
                base protegida.
              </p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-5">
              <h3 className="text-lg font-semibold text-slate-900">
                Datos reales
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Mostrar estados reales del flujo de hojas, capturas y
                resultados.
              </p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-5">
              <h3 className="text-lg font-semibold text-slate-900">
                Descarga de hojas
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Facilitar la descarga de hojas por examen desde el panel.
              </p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-5">
              <h3 className="text-lg font-semibold text-slate-900">
                Revisión manual
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Preparar los puntos de entrada para revisar ambigüedades y
                recalcular resultados.
              </p>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}

import { LoginForm } from "@/features/auth/components/login-form";
import { getSession } from "@/features/auth/server/session";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Ingresar",
};

const highlights = [
  "Cursos, estudiantes y exámenes en un solo lugar.",
  "Resultados y estados controlados desde Evalio.",
  "Hojas, capturas y revisión listas para trabajar con orden.",
];

export default async function LoginPage() {
  const session = await getSession();

  if (session) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(21,128,61,0.16),transparent_28%),radial-gradient(circle_at_bottom_right,rgba(15,23,42,0.18),transparent_26%),linear-gradient(180deg,#f8f5ef_0%,#efe6d6_100%)] px-6 py-8 sm:px-10 lg:px-16">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-[2rem] border border-slate-900/8 bg-white/80 shadow-[0_30px_120px_rgba(15,23,42,0.12)] backdrop-blur xl:grid-cols-[1.1fr_0.9fr]">
        <section className="flex flex-col justify-between bg-[linear-gradient(145deg,#0f172a_0%,#17324a_44%,#1e6a52_100%)] p-8 text-slate-50 sm:p-10 lg:p-12">
          <div className="space-y-8">
            <div className="space-y-4">
              <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-emerald-100">
                Evalio / Panel
              </span>
              <div className="space-y-3">
                <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                  Organiza tus evaluaciones con claridad y seguimiento.
                </h1>
                <p className="max-w-2xl text-sm leading-7 text-slate-200 sm:text-base">
                  Entra al panel para administrar cursos, preparar exámenes,
                  definir respuestas correctas y seguir cada hoja antes de la
                  captura desde el celular.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-1">
              {highlights.map((highlight) => (
                <article
                  key={highlight}
                  className="rounded-3xl border border-white/12 bg-white/8 p-5"
                >
                  <div className="mb-4 h-1 w-14 rounded-full bg-emerald-300" />
                  <p className="text-sm leading-6 text-slate-100">
                    {highlight}
                  </p>
                </article>
              ))}
            </div>
          </div>

          <div className="mt-10 rounded-3xl border border-white/10 bg-black/10 p-5 text-sm text-slate-200">
            <p className="font-semibold text-white">Flujo del MVP</p>
            <p className="mt-2 leading-6">
              Crear un examen, asociar estudiantes, generar hojas, capturar
              desde el celular y revisar los resultados desde el panel.
            </p>
          </div>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-10 lg:p-12">
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-2">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                Acceso seguro
              </p>
              <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
                Iniciar sesión
              </h2>
              <p className="text-sm leading-6 text-slate-600">
                Usa tus datos de acceso para entrar a Evalio.
              </p>
            </div>

            <LoginForm />
          </div>
        </section>
      </div>
    </main>
  );
}

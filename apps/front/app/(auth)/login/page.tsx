import { EvalioLogo } from "@/features/branding/components/evalio-logo";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSession } from "@/features/auth/server/session";
import { ThemeToggle } from "@/features/theme/components/theme-toggle";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Ingresar",
};

const highlights = [
  "Cursos, estudiantes y evaluaciones en un solo lugar.",
  "Resultados claros para cada hoja revisada.",
  "Capturas y seguimiento listos para trabajar con orden.",
];

export default async function LoginPage() {
  const session = await getSession();

  if (session) {
    redirect("/dashboard");
  }

  return (
    <main
      className="min-h-screen px-6 py-8 sm:px-10 lg:px-16"
      style={{
        backgroundImage:
          "radial-gradient(circle at top left, rgba(76,139,247,0.2), transparent 28%), radial-gradient(circle at bottom right, rgba(19,41,67,0.4), transparent 32%), linear-gradient(180deg, var(--brand-background-top) 0%, var(--brand-background-middle) 52%, var(--brand-background-bottom) 100%)",
      }}
    >
      <div className="mx-auto mb-6 flex max-w-6xl justify-end">
        <ThemeToggle />
      </div>
      <div
        className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-[2rem] border shadow-[0_30px_120px_rgba(15,23,42,0.34)] backdrop-blur xl:grid-cols-[1.1fr_0.9fr]"
        style={{
          borderColor: "rgba(76,139,247,0.16)",
          backgroundColor: "rgba(6,17,28,0.72)",
        }}
      >
        <section
          className="flex flex-col justify-between p-8 sm:p-10 lg:p-12"
          style={{
            backgroundImage:
              "linear-gradient(145deg, var(--brand-surface-start) 0%, var(--brand-surface-end) 100%)",
          }}
        >
          <div className="space-y-8">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <EvalioLogo size={56} priority className="rounded-[16px]" />
                <div>
                  <p
                    className="text-lg font-semibold"
                    style={{ color: "var(--brand-text)" }}
                  >
                    Evalio
                  </p>
                  <p
                    className="text-sm"
                    style={{ color: "var(--brand-text-soft)" }}
                  >
                    Plataforma de evaluación
                  </p>
                </div>
              </div>
              <span
                className="inline-flex rounded-full border px-4 py-1 text-xs font-semibold uppercase tracking-[0.24em]"
                style={{
                  borderColor: "rgba(255,255,255,0.18)",
                  backgroundColor: "rgba(255,255,255,0.08)",
                  color: "var(--brand-text-soft)",
                }}
              >
                Evalio / Acceso
              </span>
              <div className="space-y-3">
                <h1
                  className="max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl"
                  style={{ color: "var(--brand-text)" }}
                >
                  Organiza tus evaluaciones y revisa resultados con claridad.
                </h1>
                <p
                  className="max-w-2xl text-sm leading-7 sm:text-base"
                  style={{ color: "var(--brand-text-soft)" }}
                >
                  Entra para preparar evaluaciones, revisar hojas pendientes y
                  seguir el avance de cada grupo desde un solo lugar.
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-1">
              {highlights.map((highlight) => (
                <article
                  key={highlight}
                  className="rounded-3xl border p-5"
                  style={{
                    borderColor: "rgba(255,255,255,0.1)",
                    backgroundColor: "rgba(255,255,255,0.06)",
                  }}
                >
                  <div
                    className="mb-4 h-1 w-14 rounded-full"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  />
                  <p
                    className="text-sm leading-6"
                    style={{ color: "var(--brand-text)" }}
                  >
                    {highlight}
                  </p>
                </article>
              ))}
            </div>
          </div>

          <div
            className="mt-10 rounded-3xl border p-5 text-sm"
            style={{
              borderColor: "rgba(255,255,255,0.1)",
              backgroundColor: "rgba(0,0,0,0.12)",
              color: "var(--brand-text-soft)",
            }}
          >
            <p className="font-semibold" style={{ color: "var(--brand-text)" }}>
              Lo que puedes hacer aquí
            </p>
            <p className="mt-2 leading-6">
              Crear evaluaciones, revisar capturas, confirmar respuestas y
              consultar resultados sin perder el seguimiento de tus estudiantes.
            </p>
          </div>
        </section>

        <section
          className="flex items-center justify-center p-6 sm:p-10 lg:p-12"
          style={{ backgroundColor: "rgba(13,26,44,0.92)" }}
        >
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-2">
              <p
                className="text-sm font-semibold uppercase tracking-[0.2em]"
                style={{ color: "var(--brand-primary)" }}
              >
                Acceso seguro
              </p>
              <h2
                className="text-3xl font-semibold tracking-tight"
                style={{ color: "var(--brand-text)" }}
              >
                Iniciar sesión
              </h2>
              <p
                className="text-sm leading-6"
                style={{ color: "var(--brand-text-muted)" }}
              >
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

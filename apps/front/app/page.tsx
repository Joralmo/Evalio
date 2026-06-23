import { EvalioLogo } from "@/features/branding/components/evalio-logo";
import { getSession } from "@/features/auth/server/session";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  LockKeyhole,
  ScanLine,
  ShieldCheck,
  Smartphone,
  UsersRound,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Evalio | Calificación OMR para evaluaciones impresas",
  description:
    "Evalio ayuda a crear evaluaciones, imprimir hojas OMR, capturarlas desde el celular y revisar resultados en un panel privado.",
};

const workflowItems = [
  {
    title: "Crea la evaluación",
    text: "Configura cursos, estudiantes, número de preguntas y clave de respuestas.",
    icon: ClipboardCheck,
  },
  {
    title: "Imprime hojas OMR",
    text: "Genera hojas por estudiante para plantillas de 20, 30 y 50 preguntas.",
    icon: FileCheck2,
  },
  {
    title: "Escanea desde el celular",
    text: "La app móvil identifica la hoja, interpreta marcas y prepara la revisión.",
    icon: Smartphone,
  },
  {
    title: "Confirma resultados",
    text: "Las lecturas dudosas quedan para revisión antes de publicar la nota final.",
    icon: BarChart3,
  },
];

const releaseFocus = [
  "Plantillas estándar de 20, 30 y 50 preguntas",
  "Lectura OMR con control de blancos, múltiples y ambigüedades",
  "Revisión manual cuando la captura no alcanza confianza suficiente",
  "Panel privado para cursos, estudiantes, exámenes, capturas y resultados",
];

const privacyItems = [
  {
    title: "Acceso autenticado",
    text: "El panel operativo, las capturas y los resultados se mantienen detrás de sesión.",
    icon: LockKeyhole,
  },
  {
    title: "Evidencia trazable",
    text: "Cada captura conserva estado, respuestas detectadas y revisión asociada.",
    icon: ScanLine,
  },
  {
    title: "Control humano",
    text: "Evalio evita cerrar automáticamente lecturas con baja confianza.",
    icon: ShieldCheck,
  },
];

export default async function HomePage() {
  const session = await getSession();
  const panelHref = session ? "/dashboard" : "/login";
  const panelLabel = session ? "Abrir panel" : "Ingresar";

  return (
    <main className="min-h-screen bg-[#f7fafc] text-[#102033]">
      <section className="relative min-h-[88svh] overflow-hidden bg-[#07111c] text-white">
        <div className="absolute inset-0" aria-hidden="true">
          <div className="absolute inset-y-0 right-0 w-full bg-[linear-gradient(90deg,rgba(7,17,28,0.98)_0%,rgba(7,17,28,0.78)_42%,rgba(7,17,28,0.18)_100%)]" />
          <div className="absolute bottom-0 right-0 h-full w-full max-w-5xl opacity-95">
            <LandingScene />
          </div>
        </div>

        <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
          <Link href="/" className="flex items-center gap-3">
            <EvalioLogo size={42} priority className="rounded-md" />
            <span className="text-lg font-semibold">Evalio</span>
          </Link>
          <nav className="flex items-center gap-2">
            <Link
              href="#funciona"
              className="hidden px-3 py-2 text-sm font-semibold text-white/78 transition hover:text-white sm:inline-flex"
            >
              Funcionamiento
            </Link>
            <Link
              href={panelHref}
              className="inline-flex items-center gap-2 rounded-md bg-[#ffffff] px-4 py-2 text-sm font-semibold !text-[#07111c] transition hover:bg-[#d9f4e7]"
            >
              {panelLabel}
              <ArrowRight className="h-4 w-4 text-[#07111c]" />
            </Link>
          </nav>
        </header>

        <div className="relative z-10 mx-auto flex min-h-[calc(88svh-5.5rem)] max-w-7xl items-center px-5 pb-14 pt-8 sm:px-8 lg:px-10">
          <div className="max-w-3xl">
            <p className="mb-5 inline-flex rounded-md border border-white/18 bg-white/8 px-3 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#b9f2d5]">
              OMR para evaluaciones impresas
            </p>
            <h1 className="text-6xl font-semibold leading-[0.95] tracking-normal sm:text-7xl lg:text-8xl">
              Evalio
            </h1>
            <p className="mt-7 max-w-2xl text-lg leading-8 text-white/82 sm:text-xl">
              Plataforma para crear exámenes de selección múltiple, imprimir
              hojas de respuesta, escanearlas desde el celular y revisar
              resultados en un panel privado.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href={panelHref}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#4c8bf7] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b78de]"
              >
                {panelLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="#version"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-white/18 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/36 hover:bg-white/10"
              >
                Ver alcance 0.1.0
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="funciona" className="bg-[#ffffff] px-5 py-16 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#4c8bf7]">
              Flujo completo
            </p>
            <h2 className="mt-3 text-4xl font-semibold tracking-normal text-[#102033] sm:text-5xl">
              Del papel al resultado revisado.
            </h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {workflowItems.map((item) => (
              <article
                key={item.title}
                className="rounded-lg border border-[#d7e2ef] bg-[#f8fbff] p-5"
              >
                <item.icon className="h-6 w-6 text-[#4c8bf7]" />
                <h3 className="mt-5 text-lg font-semibold text-[#102033]">
                  {item.title}
                </h3>
                <p className="mt-3 text-sm leading-6 text-[#4a6078]">
                  {item.text}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="version" className="bg-[#eef6f2] px-5 py-16 sm:px-8 lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#168456]">
              Versión inicial
            </p>
            <h2 className="mt-3 text-4xl font-semibold tracking-normal text-[#102033] sm:text-5xl">
              Enfocada en las plantillas que vas a usar primero.
            </h2>
            <p className="mt-5 text-base leading-7 text-[#4a6078]">
              Evalio prioriza un flujo estable para hojas estándar antes de
              abrir formatos más complejos. La aplicación separa los casos
              confiables de los que necesitan revisión.
            </p>
          </div>
          <div className="rounded-lg border border-[#b9d8ca] bg-[#ffffff] p-6">
            <div className="grid gap-3 sm:grid-cols-3">
              {["20", "30", "50"].map((count) => (
                <div
                  key={count}
                  className="rounded-md border border-[#d7e2ef] bg-[#f7fafc] p-4"
                >
                  <p className="text-3xl font-semibold text-[#102033]">
                    {count}
                  </p>
                  <p className="mt-1 text-sm text-[#4a6078]">preguntas</p>
                </div>
              ))}
            </div>
            <ul className="mt-6 space-y-3">
              {releaseFocus.map((item) => (
                <li key={item} className="flex gap-3 text-sm leading-6 text-[#33485f]">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 flex-none text-[#168456]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-[#101820] px-5 py-16 text-white sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#f3b64a]">
                Operación privada
              </p>
              <h2 className="mt-3 text-4xl font-semibold tracking-normal sm:text-5xl">
                El contenido sensible queda dentro del panel.
              </h2>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {privacyItems.map((item) => (
                <article
                  key={item.title}
                  className="rounded-lg border border-white/12 bg-white/6 p-5"
                >
                  <item.icon className="h-6 w-6 text-[#f3b64a]" />
                  <h3 className="mt-5 text-lg font-semibold">{item.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-white/72">
                    {item.text}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-[#ffffff] px-5 py-8 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 border-t border-[#d7e2ef] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-3xl text-sm leading-6 text-[#4a6078]">
            Producto de{" "}
            <Link
              href="https://noemec.net/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#102033] underline-offset-4 hover:underline"
            >
              NoEMEC
            </Link>
            . NoEMEC SAS - NIT 901.877.916-3
          </p>
          <Link
            href={panelHref}
            className="inline-flex items-center gap-2 rounded-md bg-[#101820] px-4 py-2 text-sm font-semibold !text-[#ffffff] transition hover:bg-[#243445]"
          >
            {panelLabel}
            <ArrowRight className="h-4 w-4 text-[#ffffff]" />
          </Link>
        </div>
      </footer>
    </main>
  );
}

function LandingScene() {
  return (
    <div className="relative h-full w-full">
      <div className="absolute right-[4%] top-[14%] hidden h-[30rem] w-[22rem] rotate-6 rounded-lg border border-white/18 bg-[#ffffff] p-5 shadow-2xl shadow-black/40 md:block">
        <div className="flex items-center justify-between border-b border-[#dbe4ef] pb-4">
          <div>
            <div className="h-2 w-24 rounded-sm bg-[#102033]" />
            <div className="mt-2 h-2 w-32 rounded-sm bg-[#c7d5e4]" />
          </div>
          <div className="h-12 w-12 rounded-sm border-4 border-[#102033]" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3">
          {Array.from({ length: 30 }).map((_, index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="w-5 text-right text-[10px] font-semibold text-[#4a6078]">
                {index + 1}
              </span>
              {["A", "B", "C", "D"].map((option, optionIndex) => (
                <span
                  key={option}
                  className={[
                    "grid h-4 w-4 place-items-center rounded-full border text-[7px] font-semibold",
                    (index + optionIndex) % 7 === 0
                      ? "border-[#168456] bg-[#168456] text-white"
                      : "border-[#8fa5bd] text-[#6d8198]",
                  ].join(" ")}
                >
                  {option}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="absolute bottom-[12%] right-[18%] hidden h-[24rem] w-[12rem] -rotate-6 rounded-[2rem] border border-white/22 bg-[#111827] p-3 shadow-2xl shadow-black/50 lg:block">
        <div className="h-full rounded-[1.4rem] bg-[#eef6f2] p-3">
          <div className="h-32 rounded-lg bg-[#101820] p-3">
            <div className="h-full rounded-md border border-[#51b88b]/60">
              <div className="mx-auto mt-10 h-1 w-20 bg-[#51b88b]" />
              <div className="mx-auto mt-3 h-1 w-14 bg-[#51b88b]" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3 w-24 rounded-sm bg-[#102033]" />
            <div className="h-2 w-full rounded-sm bg-[#c7d5e4]" />
            <div className="h-2 w-4/5 rounded-sm bg-[#c7d5e4]" />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {[18, 1, 1].map((value, index) => (
              <div key={index} className="rounded-md bg-[#ffffff] p-2">
                <div className="text-lg font-semibold text-[#102033]">
                  {value}
                </div>
                <div className="mt-1 h-1.5 rounded-sm bg-[#d7e2ef]" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="absolute bottom-[8%] right-[42%] hidden rounded-lg border border-white/16 bg-[#f3b64a] px-4 py-3 text-[#101820] shadow-xl md:block">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <UsersRound className="h-4 w-4" />
          Resultados revisados
        </div>
      </div>
    </div>
  );
}

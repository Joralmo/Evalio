"use client";

import type { CourseItem } from "@/features/courses/courses.types";
import {
  createSimulacroSection,
  getExamTypeDescription,
  getSimulacroMaxOptionsCount,
  getSimulacroSectionCount,
  getSimulacroTemplateLabel,
  getSimulacroTotalQuestions,
  isSimulacroIcfesEnabled,
  normalizeExamInput,
  simulacroTemplateOptions,
  simulacroOptionPresets,
  standardOptionCountOptions,
  standardQuestionOptions,
  validateExamValues,
} from "@/features/exams/exam-form.utils";
import type {
  ExamFormErrors,
  ExamFormValues,
  ExamInput,
  ExamStatus,
  ExamType,
  SimulacroExamTemplateType,
  SimulacroOptionPreset,
} from "@/features/exams/exams.types";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

const statusOptions: Array<{ value: ExamStatus; label: string }> = [
  { value: "DRAFT", label: "Borrador" },
  { value: "PUBLISHED", label: "Publicado" },
  { value: "CLOSED", label: "Cerrado" },
  { value: "ARCHIVED", label: "Archivado" },
];

interface ExamFormProps {
  mode: "create" | "edit";
  initialValues: ExamFormValues;
  courses: CourseItem[];
  isSubmitting: boolean;
  submitError: string | null;
  onCancelEdit: () => void;
  onSubmit: (values: ExamInput) => Promise<void>;
}

export function ExamForm({
  mode,
  initialValues,
  courses,
  isSubmitting,
  submitError,
  onCancelEdit,
  onSubmit,
}: Readonly<ExamFormProps>) {
  const [values, setValues] = useState<ExamFormValues>(initialValues);
  const [errors, setErrors] = useState<ExamFormErrors>({});

  const isSimulacro = values.type === "SIMULACRO_ICFES";
  const simulacroTotalQuestions = getSimulacroTotalQuestions(values);
  const simulacroMaxOptions = getSimulacroMaxOptionsCount(values);
  const simulacroSectionCount = getSimulacroSectionCount(values);

  function clearErrors() {
    setErrors({});
  }

  function handleChange<K extends keyof ExamFormValues>(
    key: K,
    value: ExamFormValues[K],
  ) {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));
    clearErrors();
  }

  function handleExamTypeChange(nextType: ExamType) {
    if (nextType === "SIMULACRO_ICFES" && !isSimulacroIcfesEnabled) {
      return;
    }

    setValues((current) => ({
      ...current,
      type: nextType,
      templateType:
        nextType === "SIMULACRO_ICFES"
          ? current.templateType === "SIMULACRO_ICFES_V1" ||
            current.templateType === "SIMULACRO_ICFES_V2_VERTICAL"
            ? current.templateType
            : "SIMULACRO_ICFES_V2_VERTICAL"
          : current.templateType,
    }));
    clearErrors();
  }

  function handleSimulacroTemplateChange(
    nextTemplateType: SimulacroExamTemplateType,
  ) {
    setValues((current) => ({
      ...current,
      templateType: nextTemplateType,
    }));
    clearErrors();
  }

  function handleSectionChange(
    sessionIndex: number,
    sectionId: string,
    field: "name" | "questionCount" | "optionPreset",
    value: string,
  ) {
    setValues((current) => ({
      ...current,
      sessions: current.sessions.map((session, nextSessionIndex) => {
        if (nextSessionIndex !== sessionIndex) {
          return session;
        }

        return {
          ...session,
          sections: session.sections.map((section) =>
            section.id === sectionId
              ? {
                  ...section,
                  [field]:
                    field === "optionPreset"
                      ? (value as SimulacroOptionPreset)
                      : value,
                }
              : section,
          ),
        };
      }) as ExamFormValues["sessions"],
    }));
    clearErrors();
  }

  function handleAddSection(sessionIndex: number) {
    setValues((current) => ({
      ...current,
      sessions: current.sessions.map((session, nextSessionIndex) =>
        nextSessionIndex === sessionIndex
          ? {
              ...session,
              sections: [...session.sections, createSimulacroSection()],
            }
          : session,
      ) as ExamFormValues["sessions"],
    }));
    clearErrors();
  }

  function handleRemoveSection(sessionIndex: number, sectionId: string) {
    setValues((current) => ({
      ...current,
      sessions: current.sessions.map((session, nextSessionIndex) => {
        if (nextSessionIndex !== sessionIndex || session.sections.length === 1) {
          return session;
        }

        return {
          ...session,
          sections: session.sections.filter((section) => section.id !== sectionId),
        };
      }) as ExamFormValues["sessions"],
    }));
    clearErrors();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateExamValues(values);
    setErrors(validationErrors);

    if (hasValidationErrors(validationErrors, values.type)) {
      return;
    }

    await onSubmit(normalizeExamInput(values));
  }

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
          {mode === "create" ? "Nueva evaluación" : "Editar evaluación"}
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          {mode === "create"
            ? "Configura tu próxima evaluación"
            : "Actualiza la configuración de esta evaluación"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Elige si vas a crear un examen estándar o un simulacro por sesiones y
          materias. El formulario se adapta automáticamente a cada formato.
        </p>
      </div>

      <form className="mt-6 space-y-6" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700" htmlFor="title">
            Nombre de la evaluación
          </label>
          <input
            id="title"
            name="title"
            type="text"
            value={values.title}
            onChange={(event) => handleChange("title", event.target.value)}
            disabled={isSubmitting}
            placeholder="Simulacro Saber 11 - marzo"
            className={[
              "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
              errors.title
                ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
            ].join(" ")}
          />
          {errors.title ? (
            <p className="text-sm text-rose-700">{errors.title}</p>
          ) : null}
        </div>

        <div className="space-y-3">
          <div>
            <p className="text-sm font-medium text-slate-700">
              Tipo de evaluación
            </p>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              Selecciona el formato que mejor se ajuste a la prueba que vas a
              aplicar.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {(["STANDARD", "SIMULACRO_ICFES"] as const).map((type) => {
              const isSelected = values.type === type;
              const isTypeDisabled =
                type === "SIMULACRO_ICFES" && !isSimulacroIcfesEnabled;

              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleExamTypeChange(type)}
                  disabled={isSubmitting || isTypeDisabled}
                  className={[
                    "rounded-[1.75rem] border px-5 py-4 text-left transition",
                    isSelected
                      ? "border-emerald-300 bg-emerald-50 shadow-sm"
                      : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white",
                    isTypeDisabled
                      ? "cursor-not-allowed opacity-70 hover:border-slate-200 hover:bg-slate-50"
                      : "",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-semibold text-slate-950">
                          {type === "STANDARD"
                            ? "Examen estándar"
                            : "Simulacro ICFES"}
                        </p>
                        {isTypeDisabled ? (
                          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                            Próxima fase
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {getExamTypeDescription(type)}
                      </p>
                    </div>
                    <span
                      className={[
                        "mt-1 h-4 w-4 rounded-full border transition",
                        isSelected
                          ? "border-emerald-700 bg-emerald-700 shadow-[0_0_0_4px_rgba(16,185,129,0.15)]"
                          : "border-slate-300 bg-white",
                      ].join(" ")}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label
              className="text-sm font-medium text-slate-700"
              htmlFor="courseId"
            >
              Curso
            </label>
            <select
              id="courseId"
              name="courseId"
              value={values.courseId}
              onChange={(event) => handleChange("courseId", event.target.value)}
              disabled={isSubmitting}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
            >
              <option value="">Selecciona un curso</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} ({course.code})
                </option>
              ))}
            </select>
            {errors.courseId ? (
              <p className="text-sm text-rose-700">{errors.courseId}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700" htmlFor="status">
              Estado
            </label>
            <select
              id="status"
              name="status"
              value={values.status}
              onChange={(event) =>
                handleChange("status", event.target.value as ExamStatus)
              }
              disabled={isSubmitting}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
            >
              {statusOptions.map((statusOption) => (
                <option key={statusOption.value} value={statusOption.value}>
                  {statusOption.label}
                </option>
              ))}
            </select>
            {errors.status ? (
              <p className="text-sm text-rose-700">{errors.status}</p>
            ) : null}
          </div>
        </div>

        {!isSimulacro ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <label
                className="text-sm font-medium text-slate-700"
                htmlFor="totalQuestions"
              >
                Total de preguntas
              </label>
              <select
                id="totalQuestions"
                name="totalQuestions"
                value={values.totalQuestions}
                onChange={(event) =>
                  handleChange("totalQuestions", event.target.value)
                }
                disabled={isSubmitting}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
              >
                {standardQuestionOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {errors.totalQuestions ? (
                <p className="text-sm text-rose-700">{errors.totalQuestions}</p>
              ) : null}
            </div>

            <div className="space-y-2">
              <label
                className="text-sm font-medium text-slate-700"
                htmlFor="optionsCount"
              >
                Opciones por pregunta
              </label>
              <select
                id="optionsCount"
                name="optionsCount"
                value={values.optionsCount}
                onChange={(event) =>
                  handleChange("optionsCount", event.target.value)
                }
                disabled={isSubmitting}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
              >
                {standardOptionCountOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {errors.optionsCount ? (
                <p className="text-sm text-rose-700">{errors.optionsCount}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                    Formato de hoja
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    Elige cómo quieres imprimir las hojas del simulacro. La
                    revisión y el resultado siguen agrupados por sesión y
                    materia.
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                  <span className="block text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
                    Selección actual
                  </span>
                  <span className="mt-1 block font-semibold">
                    {getSimulacroTemplateLabel(values.templateType)}
                  </span>
                </div>
              </div>

              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                {simulacroTemplateOptions.map((templateOption) => {
                  const isSelected = values.templateType === templateOption.value;

                  return (
                    <button
                      key={templateOption.value}
                      type="button"
                      onClick={() =>
                        handleSimulacroTemplateChange(templateOption.value)
                      }
                      disabled={isSubmitting}
                      className={[
                        "rounded-[1.5rem] border px-5 py-4 text-left transition",
                        isSelected
                          ? "border-emerald-300 bg-emerald-50 shadow-sm"
                          : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white",
                      ].join(" ")}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-base font-semibold text-slate-950">
                            {templateOption.label}
                          </p>
                          <p className="mt-2 text-sm leading-6 text-slate-600">
                            {templateOption.description}
                          </p>
                        </div>
                        <span
                          className={[
                            "mt-1 h-4 w-4 rounded-full border transition",
                            isSelected
                              ? "border-emerald-700 bg-emerald-700 shadow-[0_0_0_4px_rgba(16,185,129,0.15)]"
                              : "border-slate-300 bg-white",
                          ].join(" ")}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {errors.templateType ? (
                <p className="mt-3 text-sm text-rose-700">{errors.templateType}</p>
              ) : null}
            </div>

            <div className="rounded-[1.75rem] border border-slate-200 bg-slate-50 p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
                    Resumen del simulacro
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    El total se calcula automáticamente según las materias que
                    añadas en cada sesión.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <SummaryCard
                    label="Preguntas"
                    value={String(simulacroTotalQuestions)}
                  />
                  <SummaryCard
                    label="Bloques"
                    value={String(simulacroSectionCount)}
                  />
                  <SummaryCard
                    label="Rango mayor"
                    value={`A-${String.fromCharCode(64 + simulacroMaxOptions)}`}
                  />
                </div>
              </div>
            </div>

            {errors.sessionConfig ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {errors.sessionConfig}
              </div>
            ) : null}

            <div className="grid gap-5 xl:grid-cols-2">
              {values.sessions.map((session, sessionIndex) => {
                const sessionErrors = errors.sessions?.[sessionIndex];
                const sessionQuestionCount = session.sections.reduce(
                  (sum, section) => sum + (Number(section.questionCount) || 0),
                  0,
                );

                return (
                  <section
                    key={session.sessionNumber}
                    className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-800">
                          Sesión {session.sessionNumber}
                        </p>
                        <h3 className="mt-2 text-xl font-semibold text-slate-950">
                          Materias y bloques
                        </h3>
                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          Define cuántas preguntas tendrá cada materia y el
                          rango de opciones permitido en ese bloque.
                        </p>
                      </div>

                      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                        <span className="block font-semibold text-slate-950">
                          {sessionQuestionCount} preguntas
                        </span>
                        <span className="mt-1 block">
                          {session.sections.length} bloque
                          {session.sections.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 space-y-4">
                      {session.sections.map((section, sectionIndex) => {
                        const sectionErrors = sessionErrors?.items[sectionIndex];

                        return (
                          <div
                            key={section.id}
                            className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Bloque {sectionIndex + 1}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveSection(sessionIndex, section.id)
                                }
                                disabled={
                                  isSubmitting || session.sections.length === 1
                                }
                                className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-slate-600 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Quitar
                              </button>
                            </div>

                            <div className="mt-4 grid gap-4">
                              <div className="space-y-2">
                                <label
                                  className="text-sm font-medium text-slate-700"
                                  htmlFor={`session-${session.sessionNumber}-section-${section.id}-name`}
                                >
                                  Materia o sección
                                </label>
                                <input
                                  id={`session-${session.sessionNumber}-section-${section.id}-name`}
                                  type="text"
                                  value={section.name}
                                  onChange={(event) =>
                                    handleSectionChange(
                                      sessionIndex,
                                      section.id,
                                      "name",
                                      event.target.value,
                                    )
                                  }
                                  disabled={isSubmitting}
                                  placeholder="Ejemplo: Matemáticas"
                                  className={[
                                    "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
                                    sectionErrors?.name
                                      ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                                      : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
                                  ].join(" ")}
                                />
                                {sectionErrors?.name ? (
                                  <p className="text-sm text-rose-700">
                                    {sectionErrors.name}
                                  </p>
                                ) : null}
                              </div>

                              <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                  <label
                                    className="text-sm font-medium text-slate-700"
                                    htmlFor={`session-${session.sessionNumber}-section-${section.id}-questions`}
                                  >
                                    Preguntas en este bloque
                                  </label>
                                  <input
                                    id={`session-${session.sessionNumber}-section-${section.id}-questions`}
                                    type="number"
                                    min="1"
                                    inputMode="numeric"
                                    value={section.questionCount}
                                    onChange={(event) =>
                                      handleSectionChange(
                                        sessionIndex,
                                        section.id,
                                        "questionCount",
                                        event.target.value,
                                      )
                                    }
                                    disabled={isSubmitting}
                                    placeholder="25"
                                    className={[
                                      "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
                                      sectionErrors?.questionCount
                                        ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                                        : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
                                    ].join(" ")}
                                  />
                                  {sectionErrors?.questionCount ? (
                                    <p className="text-sm text-rose-700">
                                      {sectionErrors.questionCount}
                                    </p>
                                  ) : null}
                                </div>

                                <div className="space-y-2">
                                  <label
                                    className="text-sm font-medium text-slate-700"
                                    htmlFor={`session-${session.sessionNumber}-section-${section.id}-options`}
                                  >
                                    Opciones permitidas
                                  </label>
                                  <select
                                    id={`session-${session.sessionNumber}-section-${section.id}-options`}
                                    value={section.optionPreset}
                                    onChange={(event) =>
                                      handleSectionChange(
                                        sessionIndex,
                                        section.id,
                                        "optionPreset",
                                        event.target.value,
                                      )
                                    }
                                    disabled={isSubmitting}
                                    className={[
                                      "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
                                      sectionErrors?.optionPreset
                                        ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                                        : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
                                    ].join(" ")}
                                  >
                                    {simulacroOptionPresets.map((preset) => (
                                      <option key={preset.value} value={preset.value}>
                                        {preset.label}
                                      </option>
                                    ))}
                                  </select>
                                  {sectionErrors?.optionPreset ? (
                                    <p className="text-sm text-rose-700">
                                      {sectionErrors.optionPreset}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {sessionErrors?.sections ? (
                        <p className="text-sm text-rose-700">
                          {sessionErrors.sections}
                        </p>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => handleAddSection(sessionIndex)}
                        disabled={isSubmitting}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <Plus className="h-4 w-4" />
                        Añadir bloque
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {submitError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {submitError}
          </div>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center rounded-2xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? mode === "create"
                ? "Guardando..."
                : "Actualizando..."
              : mode === "create"
                ? isSimulacro
                  ? "Crear simulacro"
                  : "Crear examen"
                : "Guardar cambios"}
          </button>

          {mode === "edit" ? (
            <button
              type="button"
              onClick={onCancelEdit}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancelar edición
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}

function hasValidationErrors(
  errors: ExamFormErrors,
  type: ExamType,
): boolean {
  if (
    errors.title ||
    errors.type ||
    errors.templateType ||
    errors.courseId ||
    errors.status ||
    errors.sessionConfig
  ) {
    return true;
  }

  if (type === "STANDARD") {
    return Boolean(errors.totalQuestions || errors.optionsCount);
  }

  return Boolean(
    errors.sessions?.some(
      (session) =>
        Boolean(session.sections) ||
        session.items.some(
          (section) =>
            Boolean(section.name) ||
            Boolean(section.questionCount) ||
            Boolean(section.optionPreset),
        ),
    ),
  );
}

function SummaryCard({
  label,
  value,
}: Readonly<{ label: string; value: string }>) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

"use client";

import type { CourseItem } from "@/features/courses/courses.types";
import { normalizeExamInput } from "@/features/exams/exams.api";
import type {
  ExamFormErrors,
  ExamFormValues,
  ExamInput,
  ExamStatus,
} from "@/features/exams/exams.types";
import { useState } from "react";

const totalQuestionOptions = ["20", "30", "50"] as const;
const optionCountOptions = ["4", "5"] as const;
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

  function handleChange<K extends keyof ExamFormValues>(
    key: K,
    value: ExamFormValues[K],
  ) {
    setValues((current) => ({
      ...current,
      [key]: value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: undefined,
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateExamValues(values);
    setErrors(validationErrors);

    if (
      validationErrors.title ||
      validationErrors.totalQuestions ||
      validationErrors.optionsCount ||
      validationErrors.courseId ||
      validationErrors.status
    ) {
      return;
    }

    await onSubmit(normalizeExamInput(values));
  }

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
          {mode === "create" ? "Nuevo examen" : "Editar examen"}
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          {mode === "create"
            ? "Crea un examen para tu curso"
            : "Actualiza la configuración del examen"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          En esta primera versión solo puedes crear exámenes de 20, 30 o 50 preguntas con 4 o 5 opciones por pregunta.
        </p>
      </div>

      <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700" htmlFor="title">
            Título del examen
          </label>
          <input
            id="title"
            name="title"
            type="text"
            value={values.title}
            onChange={(event) => handleChange("title", event.target.value)}
            disabled={isSubmitting}
            placeholder="Simulacro de admisión"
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
              {totalQuestionOptions.map((option) => (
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
              {optionCountOptions.map((option) => (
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
                ? "Creando..."
                : "Guardando..."
              : mode === "create"
                ? "Crear examen"
                : "Guardar cambios"}
          </button>

          {mode === "edit" ? (
            <button
              type="button"
              onClick={onCancelEdit}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center rounded-2xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancelar edicion
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}

function validateExamValues(values: ExamFormValues): ExamFormErrors {
  const normalized = normalizeExamInput(values);
  const errors: ExamFormErrors = {};

  if (normalized.title.length < 3) {
    errors.title = "El titulo debe tener al menos 3 caracteres.";
  } else if (normalized.title.length > 160) {
    errors.title = "El titulo no puede superar 160 caracteres.";
  }

  if (![20, 30, 50].includes(normalized.totalQuestions)) {
    errors.totalQuestions = "Por ahora solo se permiten 20, 30 o 50 preguntas.";
  }

  if (![4, 5].includes(normalized.optionsCount)) {
    errors.optionsCount = "Solo se permiten 4 o 5 opciones por pregunta.";
  }

  if (normalized.courseId.length < 2) {
    errors.courseId = "Debes seleccionar un curso.";
  }

  if (
    !["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"].includes(normalized.status)
  ) {
    errors.status = "El estado seleccionado no es valido.";
  }

  return errors;
}

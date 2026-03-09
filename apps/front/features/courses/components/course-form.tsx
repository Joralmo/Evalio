"use client";

import type {
  CourseFormErrors,
  CourseInput,
} from "@/features/courses/courses.types";
import { normalizeCourseInput } from "@/features/courses/courses.api";
import { useState } from "react";

interface CourseFormProps {
  mode: "create" | "edit";
  initialValues: CourseInput;
  isSubmitting: boolean;
  submitError: string | null;
  onCancelEdit: () => void;
  onSubmit: (values: CourseInput) => Promise<void>;
}

export function CourseForm({
  mode,
  initialValues,
  isSubmitting,
  submitError,
  onCancelEdit,
  onSubmit,
}: Readonly<CourseFormProps>) {
  const [values, setValues] = useState<CourseInput>(initialValues);
  const [errors, setErrors] = useState<CourseFormErrors>({});

  function handleChange<K extends keyof CourseInput>(
    key: K,
    value: CourseInput[K],
  ) {
    setValues((current) => ({
      ...current,
      [key]: key === "code" ? value.toUpperCase() : value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: undefined,
      form: undefined,
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateCourseInput(values);
    setErrors(validationErrors);

    if (validationErrors.name || validationErrors.code) {
      return;
    }

    await onSubmit(normalizeCourseInput(values));
  }

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
          {mode === "create" ? "Nuevo curso" : "Editar curso"}
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          {mode === "create"
            ? "Crea un curso para tu organización"
            : "Actualiza la información del curso"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Usa un nombre claro y un código corto para identificarlo rápidamente
          en el panel.
        </p>
      </div>

      <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700" htmlFor="name">
            Nombre del curso
          </label>
          <input
            id="name"
            name="name"
            type="text"
            value={values.name}
            onChange={(event) => handleChange("name", event.target.value)}
            disabled={isSubmitting}
            placeholder="Matematicas 11A"
            className={[
              "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
              errors.name
                ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
            ].join(" ")}
          />
          {errors.name ? (
            <p className="text-sm text-rose-700">{errors.name}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-700" htmlFor="code">
            Código
          </label>
          <input
            id="code"
            name="code"
            type="text"
            value={values.code}
            onChange={(event) => handleChange("code", event.target.value)}
            disabled={isSubmitting}
            placeholder="MAT-11A"
            className={[
              "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
              errors.code
                ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
            ].join(" ")}
          />
          <p className="text-xs leading-5 text-slate-500">
            Solo letras, números, guiones y guion bajo.
          </p>
          {errors.code ? (
            <p className="text-sm text-rose-700">{errors.code}</p>
          ) : null}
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
                ? "Crear curso"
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

function validateCourseInput(values: CourseInput): CourseFormErrors {
  const normalized = normalizeCourseInput(values);
  const errors: CourseFormErrors = {};

  if (normalized.name.length < 2) {
    errors.name = "El nombre debe tener al menos 2 caracteres.";
  } else if (normalized.name.length > 120) {
    errors.name = "El nombre no puede superar 120 caracteres.";
  }

  if (normalized.code.length < 2) {
    errors.code = "El código debe tener al menos 2 caracteres.";
  } else if (normalized.code.length > 32) {
    errors.code = "El código no puede superar 32 caracteres.";
  } else if (!/^[A-Z0-9_-]+$/.test(normalized.code)) {
    errors.code =
      "El código solo puede contener letras, números, guiones y guion bajo.";
  }

  return errors;
}

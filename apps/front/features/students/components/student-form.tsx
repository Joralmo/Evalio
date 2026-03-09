"use client";

import type { CourseItem } from "@/features/courses/courses.types";
import { normalizeStudentInput } from "@/features/students/students.api";
import type {
  StudentFormErrors,
  StudentFormValues,
  StudentInput,
} from "@/features/students/students.types";
import { useState } from "react";

interface StudentFormProps {
  mode: "create" | "edit";
  initialValues: StudentFormValues;
  courses: CourseItem[];
  isSubmitting: boolean;
  submitError: string | null;
  onCancelEdit: () => void;
  onSubmit: (values: StudentInput) => Promise<void>;
}

export function StudentForm({
  mode,
  initialValues,
  courses,
  isSubmitting,
  submitError,
  onCancelEdit,
  onSubmit,
}: Readonly<StudentFormProps>) {
  const [values, setValues] = useState<StudentFormValues>(initialValues);
  const [errors, setErrors] = useState<StudentFormErrors>({});

  function handleChange<K extends keyof StudentFormValues>(
    key: K,
    value: StudentFormValues[K],
  ) {
    setValues((current) => ({
      ...current,
      [key]: key === "studentCode" ? value.toUpperCase() : value,
    }));

    setErrors((current) => ({
      ...current,
      [key]: undefined,
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationErrors = validateStudentValues(values);
    setErrors(validationErrors);

    if (
      validationErrors.studentCode ||
      validationErrors.firstName ||
      validationErrors.lastName
    ) {
      return;
    }

    await onSubmit(normalizeStudentInput(values));
  }

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
          {mode === "create" ? "Nuevo estudiante" : "Editar estudiante"}
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          {mode === "create"
            ? "Crea un estudiante para tu organización"
            : "Actualiza la información del estudiante"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Puedes dejar el curso vacío y asignarlo más adelante si todavía no lo
          tienes definido.
        </p>
      </div>

      <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <label
            htmlFor="studentCode"
            className="text-sm font-medium text-slate-700"
          >
            Código del estudiante
          </label>
          <input
            id="studentCode"
            name="studentCode"
            type="text"
            value={values.studentCode}
            onChange={(event) =>
              handleChange("studentCode", event.target.value)
            }
            disabled={isSubmitting}
            placeholder="EST-001"
            className={[
              "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
              errors.studentCode
                ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
            ].join(" ")}
          />
          {errors.studentCode ? (
            <p className="text-sm text-rose-700">{errors.studentCode}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="firstName"
            className="text-sm font-medium text-slate-700"
          >
            Nombres
          </label>
          <input
            id="firstName"
            name="firstName"
            type="text"
            value={values.firstName}
            onChange={(event) => handleChange("firstName", event.target.value)}
            disabled={isSubmitting}
            placeholder="Joralmo"
            className={[
              "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
              errors.firstName
                ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
            ].join(" ")}
          />
          {errors.firstName ? (
            <p className="text-sm text-rose-700">{errors.firstName}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="lastName"
            className="text-sm font-medium text-slate-700"
          >
            Apellidos
          </label>
          <input
            id="lastName"
            name="lastName"
            type="text"
            value={values.lastName}
            onChange={(event) => handleChange("lastName", event.target.value)}
            disabled={isSubmitting}
            placeholder="Pro"
            className={[
              "w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition",
              errors.lastName
                ? "border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-100"
                : "border-slate-300 focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100",
            ].join(" ")}
          />
          <p className="text-xs leading-5 text-slate-500">
            Este campo es opcional.
          </p>
          {errors.lastName ? (
            <p className="text-sm text-rose-700">{errors.lastName}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="courseId"
            className="text-sm font-medium text-slate-700"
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
            <option value="">Sin curso asignado</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.name} ({course.code})
              </option>
            ))}
          </select>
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
                ? "Crear estudiante"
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

function validateStudentValues(
  values: StudentFormValues,
): StudentFormErrors {
  const normalized = normalizeStudentInput(values);
  const errors: StudentFormErrors = {};

  if (normalized.studentCode.length < 2) {
    errors.studentCode = "El código debe tener al menos 2 caracteres.";
  } else if (normalized.studentCode.length > 40) {
    errors.studentCode = "El código no puede superar 40 caracteres.";
  } else if (!/^[A-Z0-9_-]+$/.test(normalized.studentCode)) {
    errors.studentCode =
      "El código solo puede contener letras, números, guiones y guion bajo.";
  }

  if (normalized.firstName.length < 2) {
    errors.firstName = "Los nombres deben tener al menos 2 caracteres.";
  } else if (normalized.firstName.length > 120) {
    errors.firstName = "Los nombres no pueden superar 120 caracteres.";
  }

  if (normalized.lastName) {
    if (normalized.lastName.length < 2) {
      errors.lastName = "Los apellidos deben tener al menos 2 caracteres.";
    } else if (normalized.lastName.length > 120) {
      errors.lastName = "Los apellidos no pueden superar 120 caracteres.";
    }
  }

  return errors;
}

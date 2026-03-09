"use client";

import {
  CourseApiError,
  createCourse,
  listCourses,
  updateCourse,
} from "@/features/courses/courses.api";
import { CourseForm } from "@/features/courses/components/course-form";
import { CourseList } from "@/features/courses/components/course-list";
import type { CourseInput, CourseItem } from "@/features/courses/courses.types";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const emptyCourseValues: CourseInput = {
  name: "",
  code: "",
};

export function CoursesPageShell() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    // Trigger the initial fetch once when the protected page mounts.
    void loadCourses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedCourse =
    courses.find((course) => course.id === selectedCourseId) ?? null;

  function handleCreateMode() {
    setSelectedCourseId(null);
    setSubmitError(null);
    setSuccessMessage(null);
  }

  function handleSelectCourse(course: CourseItem) {
    setSelectedCourseId(course.id);
    setSubmitError(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(values: CourseInput) {
    setIsSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const response = selectedCourse
        ? await updateCourse(selectedCourse.id, values)
        : await createCourse(values);

      await loadCourses(response.data.id);
      setSuccessMessage(response.message);
    } catch (error) {
      handleError(
        error,
        setSubmitError,
        "No fue posible guardar el curso.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function loadCourses(nextSelectedCourseId?: string | null) {
    setIsLoading(true);
    setLoadError(null);

    try {
      const response = await listCourses();

      setCourses(response.data);
      setSelectedCourseId((currentSelectedCourseId) => {
        const candidate =
          nextSelectedCourseId === undefined
            ? currentSelectedCourseId
            : nextSelectedCourseId;

        if (!candidate) {
          return null;
        }

        return response.data.some((course) => course.id === candidate)
          ? candidate
          : null;
      });
    } catch (error) {
      handleError(error, setLoadError, "No fue posible cargar los cursos.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleError(
    error: unknown,
    setMessage: (message: string | null) => void,
    fallbackMessage: string,
  ) {
    if (error instanceof CourseApiError) {
      if (error.status === 401) {
        router.replace("/login?next=/dashboard/courses");
        router.refresh();
        return;
      }

      setMessage(error.message);
      return;
    }

    setMessage(fallbackMessage);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-slate-200 bg-[linear-gradient(135deg,#fffdf8_0%,#f2efe6_100%)] px-6 py-7 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-800">
          Gestión de cursos
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
          Organiza tus cursos
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
          Aquí puedes ver, crear y editar los cursos de tu organización de
          forma simple y segura.
        </p>
      </section>

      {successMessage ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <CourseList
          courses={courses}
          selectedCourseId={selectedCourseId}
          isLoading={isLoading}
          loadError={loadError}
          onCreateNew={handleCreateMode}
          onRetry={() => {
            void loadCourses();
          }}
          onSelectCourse={handleSelectCourse}
        />

        <CourseForm
          key={selectedCourse?.id ?? "new-course"}
          mode={selectedCourse ? "edit" : "create"}
          initialValues={
            selectedCourse
              ? {
                  name: selectedCourse.name,
                  code: selectedCourse.code,
                }
              : emptyCourseValues
          }
          isSubmitting={isSubmitting}
          submitError={submitError}
          onCancelEdit={handleCreateMode}
          onSubmit={handleSubmit}
        />
      </div>
    </div>
  );
}

"use client";

import { listCourses } from "@/features/courses/courses.api";
import type { CourseItem } from "@/features/courses/courses.types";
import { StudentForm } from "@/features/students/components/student-form";
import { StudentFilters } from "@/features/students/components/student-filters";
import { StudentImportActions } from "@/features/students/components/student-import-actions";
import { StudentImportPreviewModal } from "@/features/students/components/student-import-preview-modal";
import { StudentList } from "@/features/students/components/student-list";
import {
  StudentApiError,
  createStudent,
  importStudentsBatch,
  listStudents,
  updateStudent,
} from "@/features/students/students.api";
import {
  downloadStudentsTemplate,
  parseStudentsExcelFile,
  STUDENT_IMPORT_BATCH_SIZE,
} from "@/features/students/student-import.utils";
import type {
  StudentFormValues,
  StudentImportPreview,
  StudentInput,
  StudentItem,
} from "@/features/students/students.types";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const emptyStudentValues: StudentFormValues = {
  studentCode: "",
  firstName: "",
  lastName: "",
  courseId: "",
};

export function StudentsPageShell() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null,
  );
  const [selectedCourseFilter, setSelectedCourseFilter] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<StudentImportPreview | null>(
    null,
  );
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isStudentsLoading, setIsStudentsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isParsingImportFile, setIsParsingImportFile] = useState(false);
  const [isImportingBatch, setIsImportingBatch] = useState(false);

  const selectedStudent =
    students.find((student) => student.id === selectedStudentId) ?? null;

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      setIsBootstrapping(true);
      setLoadError(null);

      try {
        const [coursesResponse, studentsResponse] = await Promise.all([
          listCourses(),
          listStudents(),
        ]);

        if (cancelled) {
          return;
        }

        setCourses(coursesResponse.data);
        setStudents(studentsResponse.data);
      } catch (error) {
        if (cancelled) {
          return;
        }

        const message = resolveStudentErrorMessage(
          error,
          router,
          "/dashboard/students",
          "No fue posible cargar estudiantes y cursos.",
        );

        if (message) {
          setLoadError(message);
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [router]);

  function handleCreateMode() {
    setSelectedStudentId(null);
    setSubmitError(null);
    setImportError(null);
    setSuccessMessage(null);
  }

  function handleSelectStudent(student: StudentItem) {
    setSelectedStudentId(student.id);
    setSubmitError(null);
    setImportError(null);
    setSuccessMessage(null);
  }

  async function handleFilterChange(courseId: string) {
    setSelectedCourseFilter(courseId);
    setSelectedStudentId(null);
    setSubmitError(null);
    setImportError(null);
    setSuccessMessage(null);
    await loadStudents(courseId, null);
  }

  async function handleSubmit(values: StudentInput) {
    setIsSubmitting(true);
    setSubmitError(null);
    setImportError(null);
    setSuccessMessage(null);

    try {
      const response = selectedStudent
        ? await updateStudent(selectedStudent.id, values)
        : await createStudent(values);

      await loadStudents(selectedCourseFilter, response.data.id);
      setSuccessMessage(response.message);
    } catch (error) {
      const message = resolveStudentErrorMessage(
        error,
        router,
        "/dashboard/students",
        "No fue posible guardar el estudiante.",
      );

      if (message) {
        setSubmitError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRetry() {
    setLoadError(null);

    try {
      const [coursesResponse, studentsResponse] = await Promise.all([
        listCourses(),
        listStudents(
          selectedCourseFilter
            ? { courseId: selectedCourseFilter }
            : undefined,
        ),
      ]);

      setCourses(coursesResponse.data);
      setStudents(studentsResponse.data);
      setSelectedStudentId((currentSelectedStudentId) =>
        studentsResponse.data.some(
          (student) => student.id === currentSelectedStudentId,
        )
          ? currentSelectedStudentId
          : null,
      );
    } catch (error) {
      const message = resolveStudentErrorMessage(
        error,
        router,
        "/dashboard/students",
        "No fue posible recargar estudiantes y cursos.",
      );

      if (message) {
        setLoadError(message);
      }
    }
  }

  async function loadStudents(
    courseId: string,
    nextSelectedStudentId?: string | null,
  ) {
    setIsStudentsLoading(true);
    setLoadError(null);

    try {
      const response = await listStudents(
        courseId ? { courseId } : undefined,
      );

      setStudents(response.data);
      setSelectedStudentId((currentSelectedStudentId) => {
        const candidate =
          nextSelectedStudentId === undefined
            ? currentSelectedStudentId
            : nextSelectedStudentId;

        if (!candidate) {
          return null;
        }

        return response.data.some((student) => student.id === candidate)
          ? candidate
          : null;
      });
    } catch (error) {
      const message = resolveStudentErrorMessage(
        error,
        router,
        "/dashboard/students",
        "No fue posible cargar los estudiantes.",
      );

      if (message) {
        setLoadError(message);
      }
    } finally {
      setIsStudentsLoading(false);
    }
  }

  async function handleTemplateDownload() {
    downloadStudentsTemplate(courses);
    setImportError(null);
    setSuccessMessage(null);
  }

  async function handleExcelSelected(file: File) {
    setIsParsingImportFile(true);
    setImportError(null);
    setSuccessMessage(null);

    try {
      const preview = await parseStudentsExcelFile(file, courses);
      setImportPreview(preview);
      setIsImportModalOpen(true);
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : "No fue posible procesar el archivo.",
      );
    } finally {
      setIsParsingImportFile(false);
    }
  }

  async function handleConfirmImport() {
    if (!importPreview) {
      return;
    }

    setIsImportingBatch(true);
    setImportError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    let createdCount = 0;

    try {
      const batches = chunkStudents(
        importPreview.validStudents,
        STUDENT_IMPORT_BATCH_SIZE,
      );

      for (const batch of batches) {
        const response = await importStudentsBatch({
          students: batch,
        });

        createdCount += response.meta.created;
      }

      setIsImportModalOpen(false);
      setImportPreview(null);
      await loadStudents(selectedCourseFilter);
      setSuccessMessage(
        `Se crearon ${createdCount} estudiante${createdCount === 1 ? "" : "s"} en ${batches.length} lote${batches.length === 1 ? "" : "s"}.`,
      );
    } catch (error) {
      const message = resolveStudentErrorMessage(
        error,
        router,
        "/dashboard/students",
        "No fue posible importar el lote de estudiantes.",
      );

      if (message) {
        setImportError(
          createdCount > 0
            ? `${message} Se alcanzaron a crear ${createdCount} estudiantes antes del fallo.`
            : message,
        );
      }
    } finally {
      setIsImportingBatch(false);
    }
  }

  const activeFilterLabel =
    courses.find((course) => course.id === selectedCourseFilter)?.name ??
    (selectedCourseFilter ? "Curso no disponible" : "Todos los cursos");

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-slate-200 bg-[linear-gradient(135deg,#fffdf8_0%,#f2efe6_100%)] px-6 py-7 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-800">
          Gestión de estudiantes
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
          Administra tus estudiantes
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
          Aquí puedes ver, crear, editar e importar estudiantes con filtros por
          curso.
        </p>
      </section>

      {successMessage ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      ) : null}

      <StudentFilters
        courses={courses}
        selectedCourseId={selectedCourseFilter}
        isRefreshing={isStudentsLoading}
        onChangeCourse={(courseId) => {
          void handleFilterChange(courseId);
        }}
      />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <StudentList
          students={students}
          selectedStudentId={selectedStudentId}
          isLoading={isBootstrapping || isStudentsLoading}
          loadError={loadError}
          activeFilterLabel={activeFilterLabel}
          onCreateNew={handleCreateMode}
          onRetry={() => {
            void handleRetry();
          }}
          onSelectStudent={handleSelectStudent}
        />

        <div className="space-y-4">
          {!selectedStudent ? (
            <StudentImportActions
              isParsingFile={isParsingImportFile}
              isImporting={isImportingBatch}
              importError={importError}
              onDownloadTemplate={handleTemplateDownload}
              onSelectFile={(file) => {
                void handleExcelSelected(file);
              }}
            />
          ) : null}

          <StudentForm
            key={selectedStudent?.id ?? "new-student"}
            mode={selectedStudent ? "edit" : "create"}
            initialValues={
              selectedStudent
                ? {
                    studentCode: selectedStudent.studentCode,
                    firstName: selectedStudent.firstName,
                    lastName: selectedStudent.lastName ?? "",
                    courseId: selectedStudent.courseId ?? "",
                  }
                : emptyStudentValues
            }
            courses={courses}
            isSubmitting={isSubmitting}
            submitError={submitError}
            onCancelEdit={handleCreateMode}
            onSubmit={handleSubmit}
          />
        </div>
      </div>

      <StudentImportPreviewModal
        isOpen={isImportModalOpen}
        preview={importPreview}
        isImporting={isImportingBatch}
        onClose={() => {
          if (!isImportingBatch) {
            setIsImportModalOpen(false);
          }
        }}
        onConfirm={() => {
          void handleConfirmImport();
        }}
      />
    </div>
  );
}

function chunkStudents(students: StudentInput[], batchSize: number): StudentInput[][] {
  const batches: StudentInput[][] = [];

  for (let index = 0; index < students.length; index += batchSize) {
    batches.push(students.slice(index, index + batchSize));
  }

  return batches;
}

function resolveStudentErrorMessage(
  error: unknown,
  router: ReturnType<typeof useRouter>,
  nextPath: string,
  fallbackMessage: string,
): string | null {
  if (error instanceof StudentApiError) {
    if (error.status === 401) {
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
      router.refresh();
      return null;
    }

    return error.message;
  }

  return fallbackMessage;
}

import type { CourseItem } from "@/features/courses/courses.types";

interface StudentFiltersProps {
  courses: CourseItem[];
  selectedCourseId: string;
  isRefreshing: boolean;
  onChangeCourse: (courseId: string) => void;
}

export function StudentFilters({
  courses,
  selectedCourseId,
  isRefreshing,
  onChangeCourse,
}: Readonly<StudentFiltersProps>) {
  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-800">
            Filtros
          </p>
          <p className="text-sm leading-6 text-slate-600">
            Filtra los estudiantes por curso.
          </p>
        </div>

        <div className="min-w-0 lg:w-[340px]">
          <label
            htmlFor="student-course-filter"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Curso
          </label>
          <div className="relative">
            <select
              id="student-course-filter"
              value={selectedCourseId}
              onChange={(event) => onChangeCourse(event.target.value)}
              className="w-full appearance-none rounded-2xl border border-slate-300 bg-white px-4 py-3 pr-10 text-sm text-slate-900 outline-none transition focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100"
            >
              <option value="">Todos los cursos</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name} ({course.code})
                </option>
              ))}
            </select>

            <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
              {isRefreshing ? "..." : "Filtro"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

import type {
  AnswerOption,
  ExamFormErrors,
  ExamFormValues,
  ExamInput,
  ExamItem,
  ExamTemplateType,
  ExamType,
  SimulacroOptionPreset,
  SimulacroExamTemplateType,
  SimulacroSectionFormErrors,
  SimulacroSectionFormValue,
  SimulacroSessionFormErrors,
  SimulacroSessionFormValue,
} from "@/features/exams/exams.types";

export const standardQuestionOptions = ["20", "30", "50"] as const;
export const standardOptionCountOptions = ["4", "5"] as const;
export const isSimulacroIcfesEnabled =
  process.env.NEXT_PUBLIC_ENABLE_SIMULACRO_ICFES === "true";
export const simulacroOptionPresets: Array<{
  value: SimulacroOptionPreset;
  label: string;
}> = [
  { value: "A-C", label: "A-C" },
  { value: "A-D", label: "A-D" },
  { value: "A-E", label: "A-E" },
  { value: "A-F", label: "A-F" },
  { value: "A-G", label: "A-G" },
  { value: "A-H", label: "A-H" },
];
export const simulacroTemplateOptions: Array<{
  value: SimulacroExamTemplateType;
  label: string;
  description: string;
}> = [
  {
    value: "SIMULACRO_ICFES_V2_VERTICAL",
    label: "Formato vertical tipo ICFES",
    description:
      "Usa una sola hoja con columnas verticales y el estilo más cercano a la hoja de simulacro tradicional.",
  },
  {
    value: "SIMULACRO_ICFES_V1",
    label: "Formato por bloques",
    description:
      "Agrupa cada bloque por separado y deja más aire entre materias y secciones.",
  },
];

const simulacroSessionNumbers = [1, 2] as const;
const allAnswerOptions: AnswerOption[] = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
];

export function createEmptyExamValues(): ExamFormValues {
  return {
    title: "",
    type: "STANDARD",
    templateType: "STANDARD_V1",
    totalQuestions: "20",
    optionsCount: "4",
    courseId: "",
    status: "DRAFT",
    sessions: createDefaultSimulacroSessions(),
  };
}

export function buildExamFormValues(exam: ExamItem | null): ExamFormValues {
  if (!exam) {
    return createEmptyExamValues();
  }

  if (exam.type === "SIMULACRO_ICFES" && exam.sessionConfig) {
    const sessions = simulacroSessionNumbers.map((sessionNumber) => {
      const session = exam.sessionConfig?.sessions.find(
        (item) => item.sessionNumber === sessionNumber,
      );

      if (!session) {
        return createSimulacroSession(sessionNumber);
      }

      return {
        sessionNumber,
        sections:
          session.sections.length > 0
            ? session.sections.map((section) => ({
                id: `${section.sectionCode}-${section.questionStart}`,
                name: section.name,
                questionCount: String(section.questionCount),
                optionPreset: toSimulacroOptionPreset(section.optionLabels),
              }))
            : [createSimulacroSection()],
      } satisfies SimulacroSessionFormValue;
    }) as [SimulacroSessionFormValue, SimulacroSessionFormValue];

    return {
      title: exam.title,
      type: exam.type,
      templateType: exam.templateType,
      totalQuestions: String(exam.totalQuestions),
      optionsCount: String(exam.optionsCount),
      courseId: exam.courseId,
      status: exam.status,
      sessions,
    };
  }

  return {
    title: exam.title,
    type: "STANDARD",
    templateType: "STANDARD_V1",
    totalQuestions: String(exam.totalQuestions),
    optionsCount: String(exam.optionsCount),
    courseId: exam.courseId,
    status: exam.status,
    sessions: createDefaultSimulacroSessions(),
  };
}

export function normalizeExamInput(values: ExamFormValues): ExamInput {
  if (values.type === "STANDARD") {
    return {
      title: values.title.trim(),
      type: "STANDARD",
      totalQuestions: Number(values.totalQuestions),
      optionsCount: Number(values.optionsCount),
      courseId: values.courseId.trim(),
      status: values.status,
    };
  }

  const normalizedSessions = values.sessions.map((session) => ({
    sessionNumber: session.sessionNumber,
    name: `Sesión ${session.sessionNumber}`,
    sections: session.sections.map((section) => ({
      subjectCode: section.name.trim(),
      name: section.name.trim(),
      questionCount: Number(section.questionCount),
      optionLabels: getOptionLabelsForPreset(section.optionPreset),
    })),
  })) as [
    { sessionNumber: 1; name: string; sections: Array<{ subjectCode: string; name: string; questionCount: number; optionLabels: AnswerOption[] }> },
    { sessionNumber: 2; name: string; sections: Array<{ subjectCode: string; name: string; questionCount: number; optionLabels: AnswerOption[] }> },
  ];

  return {
    title: values.title.trim(),
    type: "SIMULACRO_ICFES",
    templateType:
      values.templateType === "SIMULACRO_ICFES_V1"
        ? "SIMULACRO_ICFES_V1"
        : "SIMULACRO_ICFES_V2_VERTICAL",
    totalQuestions: getSimulacroTotalQuestions(values),
    optionsCount: getSimulacroMaxOptionsCount(values),
    courseId: values.courseId.trim(),
    status: values.status,
    sessionConfig: {
      sessions: normalizedSessions,
    },
  };
}

export function validateExamValues(values: ExamFormValues): ExamFormErrors {
  const errors: ExamFormErrors = {};
  const normalizedTitle = values.title.trim();
  const normalizedCourseId = values.courseId.trim();

  if (normalizedTitle.length < 3) {
    errors.title = "Escribe un título de al menos 3 caracteres.";
  } else if (normalizedTitle.length > 160) {
    errors.title = "El título no puede superar 160 caracteres.";
  }

  if (normalizedCourseId.length < 2) {
    errors.courseId = "Selecciona un curso para continuar.";
  }

  if (
    !["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"].includes(values.status)
  ) {
    errors.status = "Selecciona un estado válido.";
  }

  if (values.type === "STANDARD") {
    const normalized = normalizeExamInput(values);

    if (
      !standardQuestionOptions.some(
        (option) => option === String(normalized.totalQuestions),
      )
    ) {
      errors.totalQuestions =
        "Los exámenes estándar solo permiten 20, 30 o 50 preguntas.";
    }

    if (
      !standardOptionCountOptions.some(
        (option) => option === String(normalized.optionsCount),
      )
    ) {
      errors.optionsCount = "Los exámenes estándar solo permiten 4 o 5 opciones.";
    }

    return errors;
  }

  const sessionErrors = values.sessions.map((session) => {
    const itemErrors = session.sections.map<SimulacroSectionFormErrors>(
      (section) => {
        const sectionErrors: SimulacroSectionFormErrors = {};
        const trimmedName = section.name.trim();
        const questionCount = Number(section.questionCount);

        if (trimmedName.length < 2) {
          sectionErrors.name =
            "Escribe el nombre de la materia o bloque.";
        }

        if (!Number.isInteger(questionCount) || questionCount < 1) {
          sectionErrors.questionCount =
            "Indica una cantidad válida de preguntas.";
        }

        if (!simulacroOptionPresets.some((preset) => preset.value === section.optionPreset)) {
          sectionErrors.optionPreset =
            "Selecciona el rango de opciones permitido.";
        }

        return sectionErrors;
      },
    );

    const sessionError: SimulacroSessionFormErrors = {
      items: itemErrors,
    };

    if (session.sections.length === 0) {
      sessionError.sections =
        "Añade al menos una materia en esta sesión.";
    }

    return sessionError;
  }) as [SimulacroSessionFormErrors, SimulacroSessionFormErrors];

  errors.sessions = sessionErrors;

  const hasSectionErrors = sessionErrors.some((sessionError) => {
    return (
      Boolean(sessionError.sections) ||
      sessionError.items.some(
        (item) =>
          Boolean(item.name) ||
          Boolean(item.questionCount) ||
          Boolean(item.optionPreset),
      )
    );
  });

  const totalQuestions = getSimulacroTotalQuestions(values);

  if (totalQuestions < 1) {
    errors.sessionConfig =
      "Añade materias con preguntas para calcular el simulacro.";
  } else if (hasSectionErrors) {
    errors.sessionConfig =
      "Revisa los datos marcados antes de guardar el simulacro.";
  }

  if (
    values.templateType !== "SIMULACRO_ICFES_V1" &&
    values.templateType !== "SIMULACRO_ICFES_V2_VERTICAL"
  ) {
    errors.templateType = "Selecciona un formato de hoja válido.";
  }

  errors.totalQuestions = String(totalQuestions);
  errors.optionsCount = String(getSimulacroMaxOptionsCount(values));

  return errors;
}

export function createSimulacroSession(
  sessionNumber: 1 | 2,
): SimulacroSessionFormValue {
  return {
    sessionNumber,
    sections: [createSimulacroSection()],
  };
}

export function createSimulacroSection(): SimulacroSectionFormValue {
  return {
    id: buildFormId(),
    name: "",
    questionCount: "",
    optionPreset: "A-D",
  };
}

export function createDefaultSimulacroSessions(): [
  SimulacroSessionFormValue,
  SimulacroSessionFormValue,
] {
  return [createSimulacroSession(1), createSimulacroSession(2)];
}

export function getSimulacroTotalQuestions(values: Pick<ExamFormValues, "sessions">): number {
  return values.sessions.reduce((sum, session) => {
    return (
      sum +
      session.sections.reduce((sessionSum, section) => {
        const nextCount = Number(section.questionCount);

        return sessionSum + (Number.isFinite(nextCount) && nextCount > 0 ? nextCount : 0);
      }, 0)
    );
  }, 0);
}

export function getSimulacroMaxOptionsCount(
  values: Pick<ExamFormValues, "sessions">,
): number {
  return values.sessions.reduce((maxCount, session) => {
    return Math.max(
      maxCount,
      ...session.sections.map((section) =>
        getOptionLabelsForPreset(section.optionPreset).length,
      ),
    );
  }, 0);
}

export function getSimulacroSectionCount(
  values: Pick<ExamFormValues, "sessions">,
): number {
  return values.sessions.reduce(
    (count, session) => count + session.sections.length,
    0,
  );
}

export function getOptionLabelsForPreset(
  preset: SimulacroOptionPreset,
): AnswerOption[] {
  const optionCount = preset.charCodeAt(2) - 64;

  return allAnswerOptions.slice(0, optionCount);
}

export function getOptionPresetLabel(
  preset: SimulacroOptionPreset,
): string {
  return preset;
}

export function getExamTypeLabel(type: ExamType): string {
  return type === "SIMULACRO_ICFES" ? "Simulacro ICFES" : "Examen estándar";
}

export function getExamTypeDescription(type: ExamType): string {
  return type === "SIMULACRO_ICFES"
    ? "Organiza el simulacro por sesiones y materias, con el rango de opciones que corresponda a cada bloque."
    : "Usa este formato para evaluaciones de 20, 30 o 50 preguntas con 4 o 5 opciones por pregunta.";
}

export function getSimulacroTemplateLabel(
  templateType: ExamTemplateType,
): string {
  if (templateType === "SIMULACRO_ICFES_V1") {
    return "Formato por bloques";
  }

  return "Formato vertical tipo ICFES";
}

function toSimulacroOptionPreset(
  optionLabels: AnswerOption[],
): SimulacroOptionPreset {
  const lastOption = optionLabels.at(-1) ?? "D";
  return `A-${lastOption}` as SimulacroOptionPreset;
}

function buildFormId(): string {
  return Math.random().toString(36).slice(2, 10);
}

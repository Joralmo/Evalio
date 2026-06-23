import { BadRequestException } from '@nestjs/common';
import { AnswerOption, ExamTemplateType, ExamType } from '@prisma/client';
import { assertSimulacroVerticalLayoutFits } from './simulacro-icfes-vertical-layout';

export const STANDARD_TOTAL_QUESTIONS = [20, 30, 50] as const;
export const STANDARD_OPTIONS_COUNT = [4, 5] as const;
export const SUPPORTED_ANSWER_OPTIONS: readonly AnswerOption[] = [
  AnswerOption.A,
  AnswerOption.B,
  AnswerOption.C,
  AnswerOption.D,
  AnswerOption.E,
  AnswerOption.F,
  AnswerOption.G,
  AnswerOption.H,
];

const SUBJECT_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,31}$/;

export interface ExamSectionConfigInput {
  subjectCode: string;
  name: string;
  questionCount: number;
  optionLabels: AnswerOption[];
}

export interface ExamSessionConfigSessionInput {
  sessionNumber: number;
  name?: string;
  sections: ExamSectionConfigInput[];
}

export interface ExamSessionConfigInput {
  sessions: ExamSessionConfigSessionInput[];
}

export interface ExamSessionSubjectSummaryItem {
  subjectCode: string;
  name: string;
  totalQuestions: number;
  sessionNumbers: number[];
  maxOptionsCount: number;
}

export interface ExamSessionSectionConfig {
  sectionCode: string;
  subjectCode: string;
  name: string;
  questionCount: number;
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  optionLabels: AnswerOption[];
  optionsCount: number;
}

export interface ExamSessionConfigSession {
  sessionNumber: number;
  name: string;
  questionCount: number;
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  sections: ExamSessionSectionConfig[];
}

export interface ExamSessionConfig {
  version: 1;
  totalQuestions: number;
  maxOptionsCount: number;
  sessions: ExamSessionConfigSession[];
  subjects: ExamSessionSubjectSummaryItem[];
}

export interface NormalizedExamDefinition {
  type: ExamType;
  templateType: ExamTemplateType;
  totalQuestions: number;
  optionsCount: number;
  sessionConfig: ExamSessionConfig | null;
}

export interface NormalizeExamDefinitionInput {
  type?: ExamType;
  templateType?: ExamTemplateType;
  totalQuestions?: number;
  optionsCount?: number;
  sessionConfig?: unknown;
}

export interface QuestionOptionProfile {
  questionNumber: number;
  optionLabels: AnswerOption[];
  optionsCount: number;
  sessionNumber?: number;
  sectionCode?: string;
  subjectCode?: string;
}

export function normalizeExamDefinition(
  input: NormalizeExamDefinitionInput,
): NormalizedExamDefinition {
  const type = input.type ?? ExamType.STANDARD;

  if (type === ExamType.STANDARD) {
    return normalizeStandardExamDefinition(input);
  }

  return normalizeSimulacroExamDefinition(input);
}

export function getAllowedOptions(optionsCount: number): AnswerOption[] {
  if (
    !Number.isInteger(optionsCount) ||
    optionsCount < 1 ||
    optionsCount > SUPPORTED_ANSWER_OPTIONS.length
  ) {
    throw new BadRequestException(
      `La cantidad de opciones debe estar entre 1 y ${SUPPORTED_ANSWER_OPTIONS.length}.`,
    );
  }

  return [...SUPPORTED_ANSWER_OPTIONS.slice(0, optionsCount)];
}

export function getAllowedOptionsForQuestion(
  exam: Pick<
    NormalizedExamDefinition,
    'type' | 'totalQuestions' | 'optionsCount' | 'sessionConfig'
  >,
  questionNumber: number,
): AnswerOption[] {
  if (!Number.isInteger(questionNumber)) {
    throw new BadRequestException('El número de pregunta debe ser entero.');
  }

  if (questionNumber < 1 || questionNumber > exam.totalQuestions) {
    throw new BadRequestException(
      `Los números de pregunta deben estar entre 1 y ${exam.totalQuestions}.`,
    );
  }

  if (exam.type === ExamType.STANDARD) {
    return getAllowedOptions(exam.optionsCount);
  }

  const sessionConfig = exam.sessionConfig;

  if (!sessionConfig) {
    throw new BadRequestException(
      'El simulacro necesita una configuración de sesiones válida.',
    );
  }

  for (const session of sessionConfig.sessions) {
    for (const section of session.sections) {
      if (
        questionNumber >= section.questionStart &&
        questionNumber <= section.questionEnd
      ) {
        return [...section.optionLabels];
      }
    }
  }

  throw new BadRequestException(
    `No encontramos la configuración de opciones para la pregunta ${questionNumber}.`,
  );
}

function normalizeStandardExamDefinition(
  input: NormalizeExamDefinitionInput,
): NormalizedExamDefinition {
  const totalQuestions = input.totalQuestions;
  const optionsCount = input.optionsCount;

  if (totalQuestions === undefined) {
    throw new BadRequestException(
      'Los exámenes estándar necesitan la cantidad total de preguntas.',
    );
  }

  if (optionsCount === undefined) {
    throw new BadRequestException(
      'Los exámenes estándar necesitan la cantidad de opciones.',
    );
  }

  if (
    !STANDARD_TOTAL_QUESTIONS.includes(
      totalQuestions as (typeof STANDARD_TOTAL_QUESTIONS)[number],
    )
  ) {
    throw new BadRequestException(
      `Los exámenes estándar solo permiten ${STANDARD_TOTAL_QUESTIONS.join(', ')} preguntas.`,
    );
  }

  if (
    !STANDARD_OPTIONS_COUNT.includes(
      optionsCount as (typeof STANDARD_OPTIONS_COUNT)[number],
    )
  ) {
    throw new BadRequestException(
      `Los exámenes estándar solo permiten ${STANDARD_OPTIONS_COUNT.join(' o ')} opciones.`,
    );
  }

  if (input.sessionConfig !== undefined && input.sessionConfig !== null) {
    throw new BadRequestException(
      'Los exámenes estándar no aceptan una configuración de sesiones.',
    );
  }

  const templateType = input.templateType ?? ExamTemplateType.STANDARD_V1;

  if (templateType !== ExamTemplateType.STANDARD_V1) {
    throw new BadRequestException(
      'Los exámenes estándar solo admiten la plantilla STANDARD_V1.',
    );
  }

  return {
    type: ExamType.STANDARD,
    templateType,
    totalQuestions,
    optionsCount,
    sessionConfig: null,
  };
}

function normalizeSimulacroExamDefinition(
  input: NormalizeExamDefinitionInput,
): NormalizedExamDefinition {
  const templateType =
    input.templateType ?? ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL;

  if (
    templateType !== ExamTemplateType.SIMULACRO_ICFES_V1 &&
    templateType !== ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL
  ) {
    throw new BadRequestException(
      'Los simulacros ICFES solo admiten Formato por bloques o Formato vertical tipo ICFES.',
    );
  }

  const sessionConfig = normalizeSimulacroSessionConfig(input.sessionConfig);

  if (templateType === ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL) {
    assertSimulacroVerticalLayoutFits(sessionConfig);
  }

  if (
    input.totalQuestions !== undefined &&
    input.totalQuestions !== sessionConfig.totalQuestions
  ) {
    throw new BadRequestException(
      `El total de preguntas del simulacro debe coincidir con la suma de las sesiones (${sessionConfig.totalQuestions}).`,
    );
  }

  if (
    input.optionsCount !== undefined &&
    input.optionsCount !== sessionConfig.maxOptionsCount
  ) {
    throw new BadRequestException(
      `En simulacros, optionsCount representa el máximo de opciones entre secciones (${sessionConfig.maxOptionsCount}).`,
    );
  }

  return {
    type: ExamType.SIMULACRO_ICFES,
    templateType,
    totalQuestions: sessionConfig.totalQuestions,
    optionsCount: sessionConfig.maxOptionsCount,
    sessionConfig,
  };
}

function normalizeSimulacroSessionConfig(input: unknown): ExamSessionConfig {
  if (!isRecord(input) || !Array.isArray(input.sessions)) {
    throw new BadRequestException(
      'El simulacro necesita una configuración de sesiones válida.',
    );
  }

  if (input.sessions.length !== 2) {
    throw new BadRequestException(
      'El simulacro debe definir exactamente dos sesiones.',
    );
  }

  const rawSessions = input.sessions as unknown[];
  const seenSessions = new Set<number>();
  const sortedSessions = rawSessions.slice().sort((left, right) => {
    return readSessionNumber(left) - readSessionNumber(right);
  });

  let globalQuestionStart = 1;
  let totalQuestions = 0;
  let maxOptionsCount = 0;
  const subjectSummary = new Map<
    string,
    {
      name: string;
      totalQuestions: number;
      sessionNumbers: Set<number>;
      maxOptionsCount: number;
    }
  >();

  const sessions = sortedSessions.map((session, sessionIndex) => {
    if (!isRecord(session)) {
      throw new BadRequestException(
        'Cada sesión del simulacro debe ser un objeto válido.',
      );
    }

    const sessionNumber = readSessionNumber(session);

    if (sessionNumber !== sessionIndex + 1) {
      throw new BadRequestException(
        'El simulacro debe incluir las sesiones 1 y 2, en ese orden lógico.',
      );
    }

    if (seenSessions.has(sessionNumber)) {
      throw new BadRequestException(
        `La sesión ${sessionNumber} está repetida en la configuración del simulacro.`,
      );
    }

    seenSessions.add(sessionNumber);

    if (!Array.isArray(session.sections) || session.sections.length === 0) {
      throw new BadRequestException(
        `La sesión ${sessionNumber} necesita al menos una sección.`,
      );
    }

    const sessionName = normalizeLabel(
      session.name,
      `Sesión ${sessionNumber}`,
      `La sesión ${sessionNumber} tiene un nombre inválido.`,
    );

    let sessionDisplayQuestionStart = 1;
    const sessionQuestionStart = globalQuestionStart;

    const sections = session.sections.map((section, sectionIndex) => {
      if (!isRecord(section)) {
        throw new BadRequestException(
          `La sección ${sectionIndex + 1} de la sesión ${sessionNumber} no es válida.`,
        );
      }

      const sectionName = normalizeLabel(
        section.name,
        '',
        `La sección ${sectionIndex + 1} de la sesión ${sessionNumber} necesita un nombre.`,
      );
      const subjectCode = normalizeSubjectCode(section.subjectCode);
      const questionCount = readPositiveInteger(
        section.questionCount,
        `La sección ${sectionName} de la sesión ${sessionNumber} necesita una cantidad de preguntas válida.`,
      );
      const optionLabels = normalizeOptionLabels(
        section.optionLabels,
        `La sección ${sectionName} de la sesión ${sessionNumber}`,
      );
      const sectionQuestionStart = globalQuestionStart;
      const sectionDisplayQuestionStart = sessionDisplayQuestionStart;
      const sectionQuestionEnd = sectionQuestionStart + questionCount - 1;
      const sectionDisplayQuestionEnd =
        sectionDisplayQuestionStart + questionCount - 1;

      globalQuestionStart += questionCount;
      sessionDisplayQuestionStart += questionCount;
      totalQuestions += questionCount;
      maxOptionsCount = Math.max(maxOptionsCount, optionLabels.length);

      const subjectEntry = subjectSummary.get(subjectCode);

      if (subjectEntry) {
        subjectEntry.totalQuestions += questionCount;
        subjectEntry.sessionNumbers.add(sessionNumber);
        subjectEntry.maxOptionsCount = Math.max(
          subjectEntry.maxOptionsCount,
          optionLabels.length,
        );
      } else {
        subjectSummary.set(subjectCode, {
          name: sectionName,
          totalQuestions: questionCount,
          sessionNumbers: new Set([sessionNumber]),
          maxOptionsCount: optionLabels.length,
        });
      }

      return {
        sectionCode: `S${sessionNumber}_SEC_${String(sectionIndex + 1).padStart(2, '0')}`,
        subjectCode,
        name: sectionName,
        questionCount,
        questionStart: sectionQuestionStart,
        questionEnd: sectionQuestionEnd,
        displayQuestionStart: sectionDisplayQuestionStart,
        displayQuestionEnd: sectionDisplayQuestionEnd,
        optionLabels,
        optionsCount: optionLabels.length,
      } satisfies ExamSessionSectionConfig;
    });

    const sessionQuestionEnd = globalQuestionStart - 1;
    const sessionQuestionCount = sections.reduce(
      (sum, section) => sum + section.questionCount,
      0,
    );

    return {
      sessionNumber,
      name: sessionName,
      questionCount: sessionQuestionCount,
      questionStart: sessionQuestionStart,
      questionEnd: sessionQuestionEnd,
      displayQuestionStart: 1,
      displayQuestionEnd: sessionQuestionCount,
      sections,
    } satisfies ExamSessionConfigSession;
  });

  if (sessions.length !== 2 || !seenSessions.has(1) || !seenSessions.has(2)) {
    throw new BadRequestException(
      'El simulacro debe incluir exactamente las sesiones 1 y 2.',
    );
  }

  return {
    version: 1,
    totalQuestions,
    maxOptionsCount,
    sessions,
    subjects: Array.from(subjectSummary.entries())
      .map(([subjectCode, subject]) => ({
        subjectCode,
        name: subject.name,
        totalQuestions: subject.totalQuestions,
        sessionNumbers: Array.from(subject.sessionNumbers).sort(
          (left, right) => left - right,
        ),
        maxOptionsCount: subject.maxOptionsCount,
      }))
      .sort((left, right) => left.subjectCode.localeCompare(right.subjectCode)),
  };
}

function normalizeOptionLabels(
  input: unknown,
  context: string,
): AnswerOption[] {
  if (!Array.isArray(input)) {
    throw new BadRequestException(
      `${context} necesita una lista de opciones válida.`,
    );
  }

  if (input.length < 3 || input.length > SUPPORTED_ANSWER_OPTIONS.length) {
    throw new BadRequestException(
      `${context} debe usar entre 3 y ${SUPPORTED_ANSWER_OPTIONS.length} opciones.`,
    );
  }

  const optionLabels = input.map((value, index) => {
    if (!SUPPORTED_ANSWER_OPTIONS.includes(value as AnswerOption)) {
      throw new BadRequestException(
        `${context} tiene una opción inválida en la posición ${index + 1}.`,
      );
    }

    return value as AnswerOption;
  });

  const uniqueOptions = new Set(optionLabels);

  if (uniqueOptions.size !== optionLabels.length) {
    throw new BadRequestException(
      `${context} repite opciones dentro de la misma sección.`,
    );
  }

  const expectedPrefix = SUPPORTED_ANSWER_OPTIONS.slice(0, optionLabels.length);

  for (const [index, optionLabel] of optionLabels.entries()) {
    if (optionLabel !== expectedPrefix[index]) {
      throw new BadRequestException(
        `${context} debe declarar optionLabels como un prefijo continuo desde A.`,
      );
    }
  }

  return optionLabels;
}

export function normalizeSubjectCode(value: unknown): string {
  if (typeof value !== 'string') {
    throw new BadRequestException(
      'Cada sección necesita un subjectCode válido.',
    );
  }

  const normalized = value
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');

  if (!SUBJECT_CODE_PATTERN.test(normalized)) {
    throw new BadRequestException(
      'Cada sección necesita un subjectCode estable, por ejemplo MATEMATICAS o LECTURA_CRITICA.',
    );
  }

  return normalized;
}

function normalizeLabel(
  value: unknown,
  fallback: string,
  errorMessage: string,
): string {
  if (value === undefined || value === null || value === '') {
    if (fallback.length > 0) {
      return fallback;
    }

    throw new BadRequestException(errorMessage);
  }

  if (typeof value !== 'string') {
    throw new BadRequestException(errorMessage);
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    if (fallback.length > 0) {
      return fallback;
    }

    throw new BadRequestException(errorMessage);
  }

  return trimmed;
}

function readPositiveInteger(value: unknown, errorMessage: string): number {
  if (!Number.isInteger(value) || Number(value) < 1) {
    throw new BadRequestException(errorMessage);
  }

  return Number(value);
}

function readSessionNumber(value: unknown): number {
  if (!isRecord(value) || !Number.isInteger(value.sessionNumber)) {
    throw new BadRequestException(
      'Cada sesión del simulacro necesita un sessionNumber entero.',
    );
  }

  return Number(value.sessionNumber);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

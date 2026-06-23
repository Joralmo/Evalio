import { BadRequestException } from '@nestjs/common';
import type { AnswerOption } from '@prisma/client';
import type {
  ExamSessionConfig,
  ExamSessionConfigSession,
  ExamSessionSectionConfig,
} from './exam-configuration';

export const SIMULACRO_VERTICAL_PAGE_WIDTH = 595;
export const SIMULACRO_VERTICAL_PAGE_HEIGHT = 842;
export const SIMULACRO_VERTICAL_PAGE_MARGIN = 36;
export const SIMULACRO_VERTICAL_HEADER_TOP_OFFSET = 52;
export const SIMULACRO_VERTICAL_FIELD_HEIGHT = 34;
export const SIMULACRO_VERTICAL_GRID_BOTTOM_MARGIN = 50;
export const SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH = 14;
export const SIMULACRO_VERTICAL_BASE_QUESTION_COLUMN_WIDTH = 12.6;
export const SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT = 10.2;
export const SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT = 8.2;
export const SIMULACRO_VERTICAL_SUPPLEMENTAL_GROUP_GAP = 6.2;
export const SIMULACRO_VERTICAL_BAND_GAP = 10;
export const SIMULACRO_VERTICAL_BAND_BOTTOM_PADDING = 8.5;
export const SIMULACRO_VERTICAL_BUBBLE_RADIUS = 3.05;
export const SIMULACRO_VERTICAL_SESSION_GAP = 18;
export const SIMULACRO_VERTICAL_SESSION_PADDING_X = 14;
export const SIMULACRO_VERTICAL_SESSION_PADDING_Y = 12;
export const SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT = 20;
export const SIMULACRO_VERTICAL_SESSION_TITLE_GAP = 10;
export const SIMULACRO_VERTICAL_RUN_GAP = 14;
export const SIMULACRO_VERTICAL_MIN_SCALE = 0.78;
export const SIMULACRO_VERTICAL_MIN_BUBBLE_RADIUS = 2.35;
export const SIMULACRO_VERTICAL_MIN_QUESTION_CELL_WIDTH = 10.15;

interface SimulacroVerticalRunInput {
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  questionCount: number;
  optionLabels: AnswerOption[];
}

export interface SimulacroVerticalOptionGroupLayout {
  labels: AnswerOption[];
  rowOffset: number;
}

export interface SimulacroVerticalBandLayout {
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  questionCount: number;
}

export interface SimulacroVerticalRunLayout {
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  questionCount: number;
  optionLabels: AnswerOption[];
  questionColumns: number;
  questionCellWidth: number;
  bandHeight: number;
  naturalHeight: number;
  optionGroups: SimulacroVerticalOptionGroupLayout[];
  bands: SimulacroVerticalBandLayout[];
}

export interface SimulacroVerticalSessionLayout {
  session: ExamSessionConfigSession;
  naturalHeight: number;
  runs: SimulacroVerticalRunLayout[];
}

export interface SimulacroVerticalLayoutPlan {
  questionColumns: number;
  questionCellWidth: number;
  totalNaturalHeight: number;
  scale: number;
  fitsSafely: boolean;
  effectiveBubbleRadius: number;
  effectiveQuestionCellWidth: number;
  sessions: SimulacroVerticalSessionLayout[];
}

export function buildSimulacroVerticalLayoutPlan(
  sessionConfig: ExamSessionConfig,
  availableWidth: number,
  availableHeight: number,
): SimulacroVerticalLayoutPlan {
  const questionAreaWidth =
    availableWidth -
    SIMULACRO_VERTICAL_SESSION_PADDING_X * 2 -
    SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH;
  const questionColumns = Math.max(
    1,
    Math.floor(
      questionAreaWidth / SIMULACRO_VERTICAL_BASE_QUESTION_COLUMN_WIDTH,
    ),
  );
  const questionCellWidth = questionAreaWidth / questionColumns;

  const sessions = sessionConfig.sessions.map((session) => {
    const runs = buildVerticalRuns(session).map((run) => {
      const optionGroups = buildOptionGroups(run.optionLabels);
      const bandCount = Math.ceil(run.questionCount / questionColumns);
      const bandHeight = resolveBandHeight(optionGroups);
      const bands = Array.from({ length: bandCount }, (_, bandIndex) =>
        buildBand(run, bandIndex, questionColumns),
      );

      return {
        ...run,
        questionColumns,
        questionCellWidth,
        bandHeight,
        naturalHeight:
          bandCount * bandHeight +
          Math.max(0, bandCount - 1) * SIMULACRO_VERTICAL_BAND_GAP,
        optionGroups,
        bands,
      } satisfies SimulacroVerticalRunLayout;
    });

    return {
      session,
      naturalHeight:
        SIMULACRO_VERTICAL_SESSION_PADDING_Y * 2 +
        SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT +
        SIMULACRO_VERTICAL_SESSION_TITLE_GAP +
        runs.reduce((sum, run) => sum + run.naturalHeight, 0) +
        Math.max(0, runs.length - 1) * SIMULACRO_VERTICAL_RUN_GAP,
      runs,
    } satisfies SimulacroVerticalSessionLayout;
  });

  const totalNaturalHeight =
    sessions.reduce((sum, session) => sum + session.naturalHeight, 0) +
    Math.max(0, sessions.length - 1) * SIMULACRO_VERTICAL_SESSION_GAP;
  const scale =
    totalNaturalHeight > 0
      ? Math.min(1, availableHeight / totalNaturalHeight)
      : 1;
  const effectiveBubbleRadius = SIMULACRO_VERTICAL_BUBBLE_RADIUS * scale;
  const effectiveQuestionCellWidth = questionCellWidth * scale;
  const fitsSafely =
    totalNaturalHeight * scale <= availableHeight + 0.01 &&
    scale >= SIMULACRO_VERTICAL_MIN_SCALE &&
    effectiveBubbleRadius >= SIMULACRO_VERTICAL_MIN_BUBBLE_RADIUS &&
    effectiveQuestionCellWidth >= SIMULACRO_VERTICAL_MIN_QUESTION_CELL_WIDTH;

  return {
    questionColumns,
    questionCellWidth,
    totalNaturalHeight,
    scale,
    fitsSafely,
    effectiveBubbleRadius,
    effectiveQuestionCellWidth,
    sessions,
  };
}

export function assertSimulacroVerticalLayoutFits(
  sessionConfig: ExamSessionConfig,
): SimulacroVerticalLayoutPlan {
  const plan = buildSimulacroVerticalLayoutPlan(
    sessionConfig,
    resolveSimulacroVerticalContentWidth(),
    resolveSimulacroVerticalAvailableHeight(),
  );

  if (!plan.fitsSafely) {
    throw new BadRequestException(
      'El formato vertical tipo ICFES no cabe de forma segura en una sola hoja. Reduce la cantidad de preguntas o usa Formato por bloques.',
    );
  }

  return plan;
}

export function resolveSimulacroVerticalContentWidth(): number {
  return SIMULACRO_VERTICAL_PAGE_WIDTH - SIMULACRO_VERTICAL_PAGE_MARGIN * 2;
}

export function resolveSimulacroVerticalGridTop(): number {
  const headerTop =
    SIMULACRO_VERTICAL_PAGE_HEIGHT - SIMULACRO_VERTICAL_HEADER_TOP_OFFSET;
  const firstRowY = headerTop - 52;
  const secondRowY = firstRowY - SIMULACRO_VERTICAL_FIELD_HEIGHT - 8;
  return secondRowY - 28;
}

export function resolveSimulacroVerticalAvailableHeight(): number {
  return (
    resolveSimulacroVerticalGridTop() - SIMULACRO_VERTICAL_GRID_BOTTOM_MARGIN
  );
}

function buildVerticalRuns(
  session: ExamSessionConfigSession,
): SimulacroVerticalRunInput[] {
  const runs: SimulacroVerticalRunInput[] = [];

  for (const section of session.sections) {
    const previousRun = runs.at(-1);

    if (previousRun && canMergeIntoRun(previousRun, section)) {
      previousRun.questionEnd = section.questionEnd;
      previousRun.displayQuestionEnd = section.displayQuestionEnd;
      previousRun.questionCount += section.questionCount;
      continue;
    }

    runs.push({
      questionStart: section.questionStart,
      questionEnd: section.questionEnd,
      displayQuestionStart: section.displayQuestionStart,
      displayQuestionEnd: section.displayQuestionEnd,
      questionCount: section.questionCount,
      optionLabels: [...section.optionLabels],
    });
  }

  return runs;
}

function canMergeIntoRun(
  run: SimulacroVerticalRunInput,
  section: ExamSessionSectionConfig,
): boolean {
  return (
    run.questionEnd + 1 === section.questionStart &&
    run.displayQuestionEnd + 1 === section.displayQuestionStart &&
    run.optionLabels.length === section.optionLabels.length &&
    run.optionLabels.every(
      (label, index) => label === section.optionLabels[index],
    )
  );
}

function buildOptionGroups(
  optionLabels: AnswerOption[],
): SimulacroVerticalOptionGroupLayout[] {
  if (optionLabels.length <= 4) {
    return [{ labels: [...optionLabels], rowOffset: 0 }];
  }

  return [
    { labels: optionLabels.slice(0, 4), rowOffset: 0 },
    {
      labels: optionLabels.slice(4),
      rowOffset:
        4 * SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT +
        SIMULACRO_VERTICAL_SUPPLEMENTAL_GROUP_GAP,
    },
  ];
}

function resolveBandHeight(
  optionGroups: SimulacroVerticalOptionGroupLayout[],
): number {
  const lastGroup = optionGroups[optionGroups.length - 1];
  const lastGroupBottom =
    lastGroup.rowOffset +
    lastGroup.labels.length * SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT;

  return (
    SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT +
    lastGroupBottom +
    SIMULACRO_VERTICAL_BAND_BOTTOM_PADDING
  );
}

function buildBand(
  run: SimulacroVerticalRunInput,
  bandIndex: number,
  questionColumns: number,
): SimulacroVerticalBandLayout {
  const questionStart = run.questionStart + bandIndex * questionColumns;
  const displayQuestionStart =
    run.displayQuestionStart + bandIndex * questionColumns;
  const questionCount = Math.min(
    questionColumns,
    run.questionCount - bandIndex * questionColumns,
  );

  return {
    questionStart,
    questionEnd: questionStart + questionCount - 1,
    displayQuestionStart,
    displayQuestionEnd: displayQuestionStart + questionCount - 1,
    questionCount,
  };
}

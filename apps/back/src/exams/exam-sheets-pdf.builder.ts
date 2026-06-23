import { createHash } from 'node:crypto';
import {
  ExamTemplateType,
  type AnswerOption,
  type ExamType,
} from '@prisma/client';
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import type {
  ExamSessionConfig,
  ExamSessionConfigSession,
  ExamSessionSectionConfig,
} from './exam-configuration';
import type { ExamSheetItem } from './exams.types';
import {
  SIMULACRO_VERTICAL_BAND_GAP,
  SIMULACRO_VERTICAL_BUBBLE_RADIUS,
  SIMULACRO_VERTICAL_HEADER_TOP_OFFSET,
  SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH,
  SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT,
  SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT,
  SIMULACRO_VERTICAL_RUN_GAP,
  SIMULACRO_VERTICAL_SESSION_GAP,
  SIMULACRO_VERTICAL_SESSION_PADDING_X,
  SIMULACRO_VERTICAL_SESSION_PADDING_Y,
  SIMULACRO_VERTICAL_SESSION_TITLE_GAP,
  SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT,
  buildSimulacroVerticalLayoutPlan,
  resolveSimulacroVerticalAvailableHeight,
  resolveSimulacroVerticalContentWidth,
  resolveSimulacroVerticalGridTop,
  type SimulacroVerticalLayoutPlan,
  type SimulacroVerticalRunLayout,
  type SimulacroVerticalSessionLayout,
} from './simulacro-icfes-vertical-layout';
import { addQrQuietZone, buildQrCodeMatrix } from './qr-code';

export interface RenderableExamSheetItem extends ExamSheetItem {
  markedAnswers?: Partial<Record<number, AnswerOption[]>>;
}

export type SheetIdentifierFormat = 'code39' | 'qr';

interface BuildExamSheetsPdfInput {
  exam: {
    id: string;
    title: string;
    totalQuestions: number;
    optionsCount: number;
    type?: ExamType;
    templateType?: ExamTemplateType;
    sessionConfig?: ExamSessionConfig | null;
  };
  sheets: RenderableExamSheetItem[];
  layout?: 'auto' | 'standard';
  sheetIdentifierFormat?: SheetIdentifierFormat | 'barcode' | null;
}

export type CompactSheetLayoutPreset = 'LETTER_4_UP';

interface SheetPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CompactLayoutDefinition {
  preset: CompactSheetLayoutPreset;
  pageSize: [number, number];
  rows: number;
  columns: number;
  pageMargin: number;
  columnGap: number;
  rowGap: number;
  sheetScale: number;
  sheetsPerPage: number;
}

interface SimulacroQuestionBandLayout {
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  questionCount: number;
}

interface SimulacroSectionLayout {
  section: ExamSessionSectionConfig;
  questionColumns: number;
  questionCellWidth: number;
  bandHeight: number;
  naturalHeight: number;
  bands: SimulacroQuestionBandLayout[];
}

export interface SimulacroSessionLayout {
  session: ExamSessionConfigSession;
  naturalHeight: number;
  sections: SimulacroSectionLayout[];
}

export interface SimulacroLayoutPlan {
  questionColumns: number;
  questionCellWidth: number;
  totalNaturalHeight: number;
  scale: number;
  sessions: SimulacroSessionLayout[];
}

const EXAM_SHEET_BARCODE_PREFIX = 'S';
const EXAM_SHEET_BARCODE_HASH_LENGTH = 8;
const EXAM_SHEET_BARCODE_HASH_LENGTH_VERTICAL_V2 = 7;

interface SheetRenderContext {
  page: PDFPage;
  exam: BuildExamSheetsPdfInput['exam'];
  sheet: RenderableExamSheetItem;
  sheetIdentifierFormat: SheetIdentifierFormat;
  sheetNumber: number;
  totalSheets: number;
  regularFont: PDFFont;
  boldFont: PDFFont;
  placement: SheetPlacement;
}

export interface QrFieldLayout {
  qrX: number;
  qrY: number;
  qrSize: number;
  valueX: number;
  valueY: number;
  valueMaxWidth: number;
}

interface IdentifierFieldInput {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  barcodeValue: string;
  barcodeInsetBottom?: number;
  barcodeInsetTop?: number;
  identifierFormat?: SheetIdentifierFormat;
}

const STANDARD_PAGE_SIZE = PageSizes.A4;
const BASE_PAGE_WIDTH = STANDARD_PAGE_SIZE[0];
const BASE_PAGE_HEIGHT = STANDARD_PAGE_SIZE[1];

const PAGE_MARGIN = 36;
const REFERENCE_MARK_SIZE = 12;
const REFERENCE_MARK_OFFSET = 20;
const HEADER_TOP_OFFSET = 52;
const FIELD_HEIGHT = 34;
const FIELD_GAP = 10;
const GRID_BOTTOM_MARGIN = 50;
const HEADER_LEFT_INSET = 26;
const SHEET_BARCODE_FIELD_HEIGHT = 46;
const SIMULACRO_SESSION_GAP = 16;
const SIMULACRO_SESSION_PADDING_X = 12;
const SIMULACRO_SESSION_PADDING_Y = 10;
const SIMULACRO_SESSION_TITLE_HEIGHT = 18;
const SIMULACRO_SESSION_TITLE_GAP = 8;
const SIMULACRO_SECTION_GAP = 10;
const SIMULACRO_SECTION_PADDING_X = 10;
const SIMULACRO_SECTION_PADDING_Y = 10;
const SIMULACRO_SECTION_TITLE_HEIGHT = 12;
const SIMULACRO_SECTION_TITLE_GAP = 6;
const SIMULACRO_OPTION_LABEL_WIDTH = 12;
const SIMULACRO_BASE_QUESTION_COLUMN_WIDTH = 11.2;
const SIMULACRO_NUMBER_ROW_HEIGHT = 10;
const SIMULACRO_OPTION_ROW_HEIGHT = 7.1;
const SIMULACRO_BAND_GAP = 8;
const SIMULACRO_BAND_BOTTOM_PADDING = 8;
const SIMULACRO_BUBBLE_RADIUS = 2.45;

export const LETTER_4_UP_COMPACT_LAYOUT: CompactLayoutDefinition = {
  preset: 'LETTER_4_UP',
  pageSize: [PageSizes.Letter[0], PageSizes.Letter[1]],
  rows: 2,
  columns: 2,
  pageMargin: 36,
  columnGap: 24,
  rowGap: 24,
  sheetScale: 0.96,
  sheetsPerPage: 4,
};

export async function buildExamSheetsPdf(
  input: BuildExamSheetsPdfInput,
): Promise<Uint8Array> {
  const resolvedSheetIdentifierFormat = resolveSheetIdentifierFormat(
    input.sheetIdentifierFormat,
    input.exam.templateType,
  );
  const pdfDocument = await PDFDocument.create();
  const regularFont = await pdfDocument.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDocument.embedFont(StandardFonts.HelveticaBold);
  const compactLayout = resolveCompactLayout(input);
  const renderInput = {
    ...input,
    sheetIdentifierFormat: resolvedSheetIdentifierFormat,
  };

  if (isSimulacroExam(input.exam)) {
    drawSimulacroSheets(pdfDocument, renderInput, regularFont, boldFont);
  } else if (compactLayout) {
    drawCompactSheetsPdf(
      pdfDocument,
      renderInput,
      compactLayout,
      regularFont,
      boldFont,
    );
  } else {
    drawStandardSheets(pdfDocument, renderInput, regularFont, boldFont);
  }

  return pdfDocument.save();
}

function resolveCompactLayout(
  input: BuildExamSheetsPdfInput,
): CompactLayoutDefinition | null {
  if (
    input.layout === 'standard' ||
    isSimulacroExam(input.exam) ||
    input.exam.totalQuestions !== 20
  ) {
    return null;
  }

  return LETTER_4_UP_COMPACT_LAYOUT;
}

function drawSimulacroSheets(
  pdfDocument: PDFDocument,
  input: BuildExamSheetsPdfInput,
  regularFont: PDFFont,
  boldFont: PDFFont,
) {
  for (const [index, sheet] of input.sheets.entries()) {
    const page = pdfDocument.addPage(STANDARD_PAGE_SIZE);

    drawSheet({
      page,
      exam: input.exam,
      sheet,
      sheetIdentifierFormat: resolveSheetIdentifierFormat(
        input.sheetIdentifierFormat,
        input.exam.templateType,
      ),
      sheetNumber: index + 1,
      totalSheets: input.sheets.length,
      regularFont,
      boldFont,
      placement: {
        x: 0,
        y: 0,
        width: page.getWidth(),
        height: page.getHeight(),
      },
    });
  }
}

function drawCompactSheetsPdf(
  pdfDocument: PDFDocument,
  input: BuildExamSheetsPdfInput,
  compactLayout: CompactLayoutDefinition,
  regularFont: PDFFont,
  boldFont: PDFFont,
) {
  for (
    let sheetIndex = 0;
    sheetIndex < input.sheets.length;
    sheetIndex += compactLayout.sheetsPerPage
  ) {
    const page = pdfDocument.addPage(compactLayout.pageSize);
    const placements = buildCompactPlacements(
      page.getWidth(),
      page.getHeight(),
      compactLayout,
    );
    const pageSheets = input.sheets.slice(
      sheetIndex,
      sheetIndex + compactLayout.sheetsPerPage,
    );

    pageSheets.forEach((sheet, placementIndex) => {
      drawSheet({
        page,
        exam: input.exam,
        sheet,
        sheetIdentifierFormat: resolveSheetIdentifierFormat(
          input.sheetIdentifierFormat,
          input.exam.templateType,
        ),
        sheetNumber: sheetIndex + placementIndex + 1,
        totalSheets: input.sheets.length,
        regularFont,
        boldFont,
        placement: placements[placementIndex],
      });
    });
  }
}

function drawStandardSheets(
  pdfDocument: PDFDocument,
  input: BuildExamSheetsPdfInput,
  regularFont: PDFFont,
  boldFont: PDFFont,
) {
  for (const [index, sheet] of input.sheets.entries()) {
    const page = pdfDocument.addPage(STANDARD_PAGE_SIZE);

    drawSheet({
      page,
      exam: input.exam,
      sheet,
      sheetIdentifierFormat: resolveSheetIdentifierFormat(
        input.sheetIdentifierFormat,
        input.exam.templateType,
      ),
      sheetNumber: index + 1,
      totalSheets: input.sheets.length,
      regularFont,
      boldFont,
      placement: {
        x: 0,
        y: 0,
        width: page.getWidth(),
        height: page.getHeight(),
      },
    });
  }
}

export function buildCompactPlacements(
  pageWidth: number,
  pageHeight: number,
  compactLayout: CompactLayoutDefinition = LETTER_4_UP_COMPACT_LAYOUT,
): SheetPlacement[] {
  const availableWidth = pageWidth - compactLayout.pageMargin * 2;
  const availableHeight = pageHeight - compactLayout.pageMargin * 2;
  const rawSheetHeight =
    (availableHeight - compactLayout.rowGap * (compactLayout.rows - 1)) /
    compactLayout.rows;
  const sheetHeight = rawSheetHeight * compactLayout.sheetScale;
  const sheetWidth = (sheetHeight * BASE_PAGE_WIDTH) / BASE_PAGE_HEIGHT;
  const totalWidth =
    sheetWidth * compactLayout.columns +
    compactLayout.columnGap * (compactLayout.columns - 1);
  const totalHeight =
    sheetHeight * compactLayout.rows +
    compactLayout.rowGap * (compactLayout.rows - 1);
  const startX =
    compactLayout.pageMargin + Math.max(0, (availableWidth - totalWidth) / 2);
  const startTop =
    pageHeight -
    compactLayout.pageMargin -
    Math.max(0, (availableHeight - totalHeight) / 2);
  const placements: SheetPlacement[] = [];

  for (let row = 0; row < compactLayout.rows; row += 1) {
    for (let column = 0; column < compactLayout.columns; column += 1) {
      placements.push({
        x: startX + column * (sheetWidth + compactLayout.columnGap),
        y: startTop - (row + 1) * sheetHeight - row * compactLayout.rowGap,
        width: sheetWidth,
        height: sheetHeight,
      });
    }
  }

  return placements;
}

function drawSheet(context: SheetRenderContext) {
  drawReferenceMarks(context);
  drawSheetFrame(context);

  if (isSimulacroVerticalExam(context.exam)) {
    const gridTopY = drawSimulacroVerticalHeader(context);
    drawSimulacroVerticalAnswerGrid(context, gridTopY);
    return;
  }

  if (isSimulacroExam(context.exam)) {
    const gridTopY = drawSimulacroHeader(context);
    drawSimulacroAnswerGrid(context, gridTopY);
    return;
  }

  const gridTopY = drawHeader(context);
  drawAnswerGrid(context, gridTopY);
}

function drawReferenceMarks(context: SheetRenderContext) {
  const positions = [
    {
      x: REFERENCE_MARK_OFFSET,
      y: BASE_PAGE_HEIGHT - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
    },
    {
      x: BASE_PAGE_WIDTH - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
      y: BASE_PAGE_HEIGHT - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
    },
    {
      x: REFERENCE_MARK_OFFSET,
      y: REFERENCE_MARK_OFFSET,
    },
    {
      x: BASE_PAGE_WIDTH - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
      y: REFERENCE_MARK_OFFSET,
    },
  ];

  for (const position of positions) {
    context.page.drawRectangle({
      x: scaleX(context, position.x),
      y: scaleY(context, position.y),
      width: scaleSize(context, REFERENCE_MARK_SIZE),
      height: scaleSize(context, REFERENCE_MARK_SIZE),
      color: rgb(0, 0, 0),
    });
  }
}

function drawSheetFrame(context: SheetRenderContext) {
  context.page.drawRectangle({
    x: scaleX(context, PAGE_MARGIN),
    y: scaleY(context, PAGE_MARGIN),
    width: scaleSize(context, BASE_PAGE_WIDTH - PAGE_MARGIN * 2),
    height: scaleSize(context, BASE_PAGE_HEIGHT - PAGE_MARGIN * 2),
    borderColor: rgb(0.1, 0.1, 0.1),
    borderWidth: Math.max(0.35, scaleStroke(context, 1)),
  });
}

function drawHeader(context: SheetRenderContext): number {
  const headerTop = BASE_PAGE_HEIGHT - HEADER_TOP_OFFSET;
  const contentWidth = BASE_PAGE_WIDTH - PAGE_MARGIN * 2;

  drawText(context, context.exam.title, {
    x: PAGE_MARGIN + HEADER_LEFT_INSET,
    y: headerTop,
    size: 15,
    font: context.boldFont,
    color: rgb(0.08, 0.08, 0.08),
  });

  const pageLabel = `${context.sheetNumber}/${context.totalSheets}`;
  drawText(context, pageLabel, {
    x:
      BASE_PAGE_WIDTH -
      PAGE_MARGIN -
      context.regularFont.widthOfTextAtSize(pageLabel, 9),
    y: headerTop + 1,
    size: 9,
    font: context.regularFont,
    color: rgb(0.2, 0.2, 0.2),
  });

  drawText(context, 'Hoja de respuestas', {
    x: PAGE_MARGIN + HEADER_LEFT_INSET,
    y: headerTop - 15,
    size: 9.5,
    font: context.regularFont,
    color: rgb(0.3, 0.3, 0.3),
  });

  const firstRowY = headerTop - 56;
  const secondRowY = firstRowY - FIELD_HEIGHT - 8;
  const leftWidth = contentWidth * 0.66;
  const rightWidth = contentWidth - leftWidth - FIELD_GAP;

  drawFieldBox(context, {
    x: PAGE_MARGIN,
    y: firstRowY,
    width: leftWidth,
    height: FIELD_HEIGHT,
    label: 'STUDENT',
    value: buildStudentName(context.sheet),
  });

  drawFieldBox(context, {
    x: PAGE_MARGIN + leftWidth + FIELD_GAP,
    y: firstRowY,
    width: rightWidth,
    height: FIELD_HEIGHT,
    label: 'CODIGO ESTUDIANTE',
    value: context.sheet.student.studentCode,
  });

  drawBarcodeField(context, {
    x: PAGE_MARGIN,
    y: secondRowY,
    width: contentWidth,
    height: SHEET_BARCODE_FIELD_HEIGHT,
    label: 'CODIGO DE HOJA',
    barcodeValue: buildSheetBarcodeValue(
      context.sheet,
      context.exam.templateType,
    ),
    identifierFormat: context.sheetIdentifierFormat,
  });

  drawText(
    context,
    `Marca una opcion por pregunta. ${context.exam.totalQuestions} preguntas y ${context.exam.optionsCount} opciones.`,
    {
      x: PAGE_MARGIN + 2,
      y: secondRowY - 18,
      size: 8.5,
      font: context.regularFont,
      color: rgb(0.24, 0.24, 0.24),
    },
  );

  return secondRowY - 28;
}

function drawFieldBox(
  context: SheetRenderContext,
  input: {
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    value: string;
    valueSize?: number;
    minValueSize?: number;
  },
) {
  context.page.drawRectangle({
    x: scaleX(context, input.x),
    y: scaleY(context, input.y),
    width: scaleSize(context, input.width),
    height: scaleSize(context, input.height),
    borderColor: rgb(0.18, 0.18, 0.18),
    borderWidth: Math.max(0.25, scaleStroke(context, 0.8)),
  });

  drawText(context, input.label, {
    x: input.x + 8,
    y: input.y + input.height - 12,
    size: 7,
    font: context.regularFont,
    color: rgb(0.35, 0.35, 0.35),
  });

  const resolvedSize = resolveTextSizeToFitWidth(
    input.value,
    context.boldFont,
    input.valueSize ?? 10,
    input.width - 16,
    input.minValueSize ?? 7,
  );

  drawText(context, input.value, {
    x: input.x + 8,
    y: input.y + 11,
    size: resolvedSize,
    font: context.boldFont,
    color: rgb(0.08, 0.08, 0.08),
    maxWidth: input.width - 16,
  });
}

function drawBarcodeField(
  context: SheetRenderContext,
  input: IdentifierFieldInput,
) {
  context.page.drawRectangle({
    x: scaleX(context, input.x),
    y: scaleY(context, input.y),
    width: scaleSize(context, input.width),
    height: scaleSize(context, input.height),
    borderColor: rgb(0.18, 0.18, 0.18),
    borderWidth: Math.max(0.25, scaleStroke(context, 0.8)),
  });

  drawText(context, input.label, {
    x: input.x + 8,
    y: input.y + input.height - 12,
    size: 7,
    font: context.regularFont,
    color: rgb(0.35, 0.35, 0.35),
  });

  const resolvedIdentifierFormat =
    input.identifierFormat ?? context.sheetIdentifierFormat;
  const barcodeInsetBottom = input.barcodeInsetBottom ?? 8;
  const barcodeInsetTop = input.barcodeInsetTop ?? 12;

  if (resolvedIdentifierFormat === 'qr') {
    drawQrIdentifier(context, {
      x: input.x,
      y: input.y,
      width: input.width,
      height: input.height,
      barcodeValue: input.barcodeValue,
      barcodeInsetBottom,
      barcodeInsetTop,
    });
    return;
  }

  drawCode39Barcode(context, {
    x: input.x + 8,
    y: input.y + barcodeInsetBottom,
    width: input.width - 16,
    height: input.height - barcodeInsetBottom - barcodeInsetTop,
    value: input.barcodeValue,
  });
}

function drawAnswerGrid(context: SheetRenderContext, gridTop: number) {
  const columnCount = context.exam.totalQuestions === 20 ? 2 : 3;
  const questionsPerColumn = Math.ceil(
    context.exam.totalQuestions / columnCount,
  );
  const columnGap = 14;
  const usableWidth = BASE_PAGE_WIDTH - PAGE_MARGIN * 2;
  const columnWidth =
    (usableWidth - columnGap * (columnCount - 1)) / columnCount;
  const gridBottom = GRID_BOTTOM_MARGIN;
  const columnHeaderHeight = 24;
  const rowCount = questionsPerColumn;
  const rowHeight = Math.max(
    20,
    Math.floor((gridTop - gridBottom - columnHeaderHeight) / rowCount),
  );

  for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
    const startQuestion = columnIndex * questionsPerColumn + 1;
    const endQuestion = Math.min(
      context.exam.totalQuestions,
      startQuestion + questionsPerColumn - 1,
    );

    if (startQuestion > context.exam.totalQuestions) {
      continue;
    }

    const columnX = PAGE_MARGIN + columnIndex * (columnWidth + columnGap);
    const questionLabelWidth = 26;
    const bubbleStartX = columnX + questionLabelWidth + 18;
    const bubbleGap = Math.min(
      28,
      (columnWidth - questionLabelWidth - 28) / context.exam.optionsCount,
    );

    context.page.drawRectangle({
      x: scaleX(context, columnX),
      y: scaleY(context, gridBottom),
      width: scaleSize(context, columnWidth),
      height: scaleSize(context, gridTop - gridBottom),
      borderColor: rgb(0.82, 0.82, 0.82),
      borderWidth: Math.max(0.16, scaleStroke(context, 0.6)),
    });

    drawText(context, 'Q', {
      x: columnX + 8,
      y: gridTop - 15,
      size: 8,
      font: context.boldFont,
      color: rgb(0.12, 0.12, 0.12),
    });

    getOptionLabels(context.exam.optionsCount).forEach(
      (option, optionIndex) => {
        const bubbleCenterX = bubbleStartX + optionIndex * bubbleGap;
        drawText(context, option, {
          x: bubbleCenterX - 2.5,
          y: gridTop - 15,
          size: 8,
          font: context.boldFont,
          color: rgb(0.12, 0.12, 0.12),
        });
      },
    );

    context.page.drawLine({
      start: {
        x: scaleX(context, columnX),
        y: scaleY(context, gridTop - columnHeaderHeight),
      },
      end: {
        x: scaleX(context, columnX + columnWidth),
        y: scaleY(context, gridTop - columnHeaderHeight),
      },
      thickness: Math.max(0.18, scaleStroke(context, 0.8)),
      color: rgb(0.18, 0.18, 0.18),
    });

    for (
      let questionNumber = startQuestion;
      questionNumber <= endQuestion;
      questionNumber += 1
    ) {
      const rowIndex = questionNumber - startQuestion;
      const centerY =
        gridTop - columnHeaderHeight - rowIndex * rowHeight - rowHeight / 2;

      drawText(context, String(questionNumber).padStart(2, '0'), {
        x: columnX + 6,
        y: centerY - 4,
        size: 8,
        font: context.regularFont,
        color: rgb(0.16, 0.16, 0.16),
      });

      for (
        let optionIndex = 0;
        optionIndex < context.exam.optionsCount;
        optionIndex += 1
      ) {
        const bubbleCenterX = bubbleStartX + optionIndex * bubbleGap;
        const optionLabel = getOptionLabels(context.exam.optionsCount)[
          optionIndex
        ];

        context.page.drawCircle({
          x: scaleX(context, bubbleCenterX),
          y: scaleY(context, centerY),
          size: scaleSize(
            context,
            Math.min(8, Math.max(6.8, rowHeight * 0.28)),
          ),
          borderColor: rgb(0.15, 0.15, 0.15),
          borderWidth: Math.max(0.25, scaleStroke(context, 1)),
        });

        if (
          optionLabel &&
          context.sheet.markedAnswers?.[questionNumber]?.includes(
            optionLabel as AnswerOption,
          )
        ) {
          const primaryFillRadius = Math.min(
            6.4,
            Math.max(5.3, rowHeight * 0.245),
          );
          const secondaryFillRadius = Math.min(
            4.8,
            Math.max(3.8, rowHeight * 0.18),
          );
          const tertiaryFillRadius = Math.min(
            3.6,
            Math.max(2.8, rowHeight * 0.13),
          );

          context.page.drawCircle({
            x: scaleX(context, bubbleCenterX - 0.2),
            y: scaleY(context, centerY + 0.1),
            size: scaleSize(context, primaryFillRadius),
            color: rgb(0.08, 0.08, 0.08),
          });
          context.page.drawCircle({
            x: scaleX(context, bubbleCenterX - 0.9),
            y: scaleY(context, centerY + 0.55),
            size: scaleSize(context, secondaryFillRadius),
            color: rgb(0.04, 0.04, 0.04),
          });
          context.page.drawCircle({
            x: scaleX(context, bubbleCenterX + 0.7),
            y: scaleY(context, centerY - 0.45),
            size: scaleSize(context, tertiaryFillRadius),
            color: rgb(0, 0, 0),
          });
          context.page.drawLine({
            start: {
              x: scaleX(context, bubbleCenterX - 2.1),
              y: scaleY(context, centerY - 0.95),
            },
            end: {
              x: scaleX(context, bubbleCenterX + 1.9),
              y: scaleY(context, centerY + 1.15),
            },
            thickness: Math.max(0.45, scaleStroke(context, 1.1)),
            color: rgb(0.02, 0.02, 0.02),
          });
        }
      }

      if (questionNumber < endQuestion) {
        context.page.drawLine({
          start: {
            x: scaleX(context, columnX + 4),
            y: scaleY(context, centerY - rowHeight / 2 + 2),
          },
          end: {
            x: scaleX(context, columnX + columnWidth - 4),
            y: scaleY(context, centerY - rowHeight / 2 + 2),
          },
          thickness: Math.max(0.1, scaleStroke(context, 0.35)),
          color: rgb(0.9, 0.9, 0.9),
        });
      }
    }
  }
}

function drawSimulacroHeader(context: SheetRenderContext): number {
  const headerTop = BASE_PAGE_HEIGHT - HEADER_TOP_OFFSET;
  const contentWidth = BASE_PAGE_WIDTH - PAGE_MARGIN * 2;

  drawText(context, context.exam.title, {
    x: PAGE_MARGIN + HEADER_LEFT_INSET,
    y: headerTop,
    size: 14.5,
    font: context.boldFont,
    color: rgb(0.08, 0.08, 0.08),
  });

  const pageLabel = `${context.sheetNumber}/${context.totalSheets}`;
  drawText(context, pageLabel, {
    x:
      BASE_PAGE_WIDTH -
      PAGE_MARGIN -
      context.regularFont.widthOfTextAtSize(pageLabel, 9),
    y: headerTop + 1,
    size: 9,
    font: context.regularFont,
    color: rgb(0.2, 0.2, 0.2),
  });

  drawText(context, 'Hoja de respuestas del simulacro', {
    x: PAGE_MARGIN + HEADER_LEFT_INSET,
    y: headerTop - 15,
    size: 9.2,
    font: context.regularFont,
    color: rgb(0.3, 0.3, 0.3),
  });

  const firstRowY = headerTop - 52;
  const secondRowY = firstRowY - FIELD_HEIGHT - 8;
  const leftWidth = contentWidth * 0.66;
  const rightWidth = contentWidth - leftWidth - FIELD_GAP;

  drawFieldBox(context, {
    x: PAGE_MARGIN,
    y: firstRowY,
    width: leftWidth,
    height: FIELD_HEIGHT,
    label: 'ESTUDIANTE',
    value: buildStudentName(context.sheet),
  });

  drawFieldBox(context, {
    x: PAGE_MARGIN + leftWidth + FIELD_GAP,
    y: firstRowY,
    width: rightWidth,
    height: FIELD_HEIGHT,
    label: 'CODIGO ESTUDIANTE',
    value: context.sheet.student.studentCode,
  });

  drawBarcodeField(context, {
    x: PAGE_MARGIN,
    y: secondRowY,
    width: contentWidth,
    height: SHEET_BARCODE_FIELD_HEIGHT,
    label: 'CODIGO DE HOJA',
    barcodeValue: buildSheetBarcodeValue(
      context.sheet,
      context.exam.templateType,
    ),
    identifierFormat: context.sheetIdentifierFormat,
  });

  drawText(
    context,
    'Marca una opcion por pregunta. Las respuestas estan organizadas por sesion y materia.',
    {
      x: PAGE_MARGIN + 2,
      y: secondRowY - 18,
      size: 8.3,
      font: context.regularFont,
      color: rgb(0.24, 0.24, 0.24),
      maxWidth: contentWidth,
    },
  );

  return secondRowY - 28;
}

function drawSimulacroVerticalHeader(context: SheetRenderContext): number {
  const headerTop = BASE_PAGE_HEIGHT - SIMULACRO_VERTICAL_HEADER_TOP_OFFSET;
  const contentWidth = resolveSimulacroVerticalContentWidth();
  const firstRowY = headerTop - 52;
  const secondRowY = firstRowY - FIELD_HEIGHT - 8;
  const leftWidth = contentWidth * 0.66;
  const rightWidth = contentWidth - leftWidth - FIELD_GAP;

  drawText(context, context.exam.title, {
    x: PAGE_MARGIN + HEADER_LEFT_INSET,
    y: headerTop,
    size: 15,
    font: context.boldFont,
    color: rgb(0.08, 0.08, 0.08),
  });

  const pageLabel = `${context.sheetNumber}/${context.totalSheets}`;
  drawText(context, pageLabel, {
    x:
      BASE_PAGE_WIDTH -
      PAGE_MARGIN -
      context.regularFont.widthOfTextAtSize(pageLabel, 9),
    y: headerTop + 1,
    size: 9,
    font: context.regularFont,
    color: rgb(0.2, 0.2, 0.2),
  });

  drawText(context, 'Hoja de respuestas del simulacro', {
    x: PAGE_MARGIN + HEADER_LEFT_INSET,
    y: headerTop - 15,
    size: 9.1,
    font: context.regularFont,
    color: rgb(0.3, 0.3, 0.3),
  });

  drawFieldBox(context, {
    x: PAGE_MARGIN,
    y: firstRowY,
    width: leftWidth,
    height: FIELD_HEIGHT,
    label: 'ESTUDIANTE',
    value: buildStudentName(context.sheet),
  });

  drawFieldBox(context, {
    x: PAGE_MARGIN + leftWidth + FIELD_GAP,
    y: firstRowY,
    width: rightWidth,
    height: FIELD_HEIGHT,
    label: 'CODIGO ESTUDIANTE',
    value: context.sheet.student.studentCode,
  });

  drawBarcodeField(context, {
    x: PAGE_MARGIN,
    y: secondRowY,
    width: contentWidth,
    height: SHEET_BARCODE_FIELD_HEIGHT,
    label: 'CODIGO DE HOJA',
    barcodeValue: buildSheetBarcodeValue(
      context.sheet,
      context.exam.templateType,
    ),
    barcodeInsetBottom: 6,
    barcodeInsetTop: 10,
    identifierFormat: context.sheetIdentifierFormat,
  });

  drawText(context, 'Marca una opcion por pregunta.', {
    x: PAGE_MARGIN + 2,
    y: secondRowY - 18,
    size: 8.4,
    font: context.regularFont,
    color: rgb(0.24, 0.24, 0.24),
  });

  return resolveSimulacroVerticalGridTop();
}

export function buildSimulacroLayoutPlan(
  sessionConfig: ExamSessionConfig,
  availableWidth: number,
  availableHeight: number,
): SimulacroLayoutPlan {
  const questionAreaWidth =
    availableWidth -
    SIMULACRO_SESSION_PADDING_X * 2 -
    SIMULACRO_SECTION_PADDING_X * 2 -
    SIMULACRO_OPTION_LABEL_WIDTH;
  const questionColumns = Math.max(
    1,
    Math.floor(questionAreaWidth / SIMULACRO_BASE_QUESTION_COLUMN_WIDTH),
  );
  const questionCellWidth = questionAreaWidth / questionColumns;

  const sessions = sessionConfig.sessions.map((session) => {
    const sections = session.sections.map((section) => {
      const bandCount = Math.ceil(section.questionCount / questionColumns);
      const bandHeight =
        SIMULACRO_NUMBER_ROW_HEIGHT +
        section.optionsCount * SIMULACRO_OPTION_ROW_HEIGHT +
        SIMULACRO_BAND_BOTTOM_PADDING;
      const bands = Array.from({ length: bandCount }, (_, bandIndex) => {
        const questionStart =
          section.questionStart + bandIndex * questionColumns;
        const displayQuestionStart =
          section.displayQuestionStart + bandIndex * questionColumns;
        const questionCount = Math.min(
          questionColumns,
          section.questionCount - bandIndex * questionColumns,
        );

        return {
          questionStart,
          questionEnd: questionStart + questionCount - 1,
          displayQuestionStart,
          displayQuestionEnd: displayQuestionStart + questionCount - 1,
          questionCount,
        } satisfies SimulacroQuestionBandLayout;
      });

      return {
        section,
        questionColumns,
        questionCellWidth,
        bandHeight,
        naturalHeight:
          SIMULACRO_SECTION_PADDING_Y * 2 +
          SIMULACRO_SECTION_TITLE_HEIGHT +
          SIMULACRO_SECTION_TITLE_GAP +
          bandCount * bandHeight +
          Math.max(0, bandCount - 1) * SIMULACRO_BAND_GAP,
        bands,
      } satisfies SimulacroSectionLayout;
    });

    return {
      session,
      naturalHeight:
        SIMULACRO_SESSION_PADDING_Y * 2 +
        SIMULACRO_SESSION_TITLE_HEIGHT +
        SIMULACRO_SESSION_TITLE_GAP +
        sections.reduce((sum, section) => sum + section.naturalHeight, 0) +
        Math.max(0, sections.length - 1) * SIMULACRO_SECTION_GAP,
      sections,
    } satisfies SimulacroSessionLayout;
  });

  const totalNaturalHeight =
    sessions.reduce((sum, session) => sum + session.naturalHeight, 0) +
    Math.max(0, sessions.length - 1) * SIMULACRO_SESSION_GAP;
  const scale =
    totalNaturalHeight > 0
      ? Math.min(1, availableHeight / totalNaturalHeight)
      : 1;

  return {
    questionColumns,
    questionCellWidth,
    totalNaturalHeight,
    scale,
    sessions,
  };
}

function drawSimulacroAnswerGrid(context: SheetRenderContext, gridTop: number) {
  const sessionConfig = context.exam.sessionConfig;

  if (!sessionConfig) {
    drawAnswerGrid(context, gridTop);
    return;
  }

  const contentWidth = BASE_PAGE_WIDTH - PAGE_MARGIN * 2;
  const availableHeight = gridTop - GRID_BOTTOM_MARGIN;
  const layoutPlan = buildSimulacroLayoutPlan(
    sessionConfig,
    contentWidth,
    availableHeight,
  );

  let sessionTop = gridTop;

  layoutPlan.sessions.forEach((sessionLayout, sessionIndex) => {
    drawSimulacroSession(
      context,
      sessionLayout,
      sessionTop,
      contentWidth,
      layoutPlan,
    );

    sessionTop -= sessionLayout.naturalHeight * layoutPlan.scale;

    if (sessionIndex < layoutPlan.sessions.length - 1) {
      sessionTop -= SIMULACRO_SESSION_GAP * layoutPlan.scale;
    }
  });
}

function drawSimulacroVerticalAnswerGrid(
  context: SheetRenderContext,
  gridTop: number,
) {
  const sessionConfig = context.exam.sessionConfig;

  if (!sessionConfig) {
    drawAnswerGrid(context, gridTop);
    return;
  }

  const layoutPlan = buildSimulacroVerticalLayoutPlan(
    sessionConfig,
    resolveSimulacroVerticalContentWidth(),
    resolveSimulacroVerticalAvailableHeight(),
  );

  if (!layoutPlan.fitsSafely) {
    throw new Error(
      'El formato vertical tipo ICFES no cabe de forma segura en una sola hoja. Usa Formato por bloques para este simulacro.',
    );
  }

  let sessionTop = gridTop;

  layoutPlan.sessions.forEach((sessionLayout, sessionIndex) => {
    drawSimulacroVerticalSession(
      context,
      sessionLayout,
      sessionTop,
      layoutPlan,
    );

    sessionTop -= sessionLayout.naturalHeight * layoutPlan.scale;

    if (sessionIndex < layoutPlan.sessions.length - 1) {
      sessionTop -= SIMULACRO_VERTICAL_SESSION_GAP * layoutPlan.scale;
    }
  });
}

function drawSimulacroVerticalSession(
  context: SheetRenderContext,
  sessionLayout: SimulacroVerticalSessionLayout,
  topY: number,
  layoutPlan: SimulacroVerticalLayoutPlan,
) {
  const scale = layoutPlan.scale;
  const sessionX = PAGE_MARGIN;
  const sessionWidth = resolveSimulacroVerticalContentWidth();
  const sessionHeight = sessionLayout.naturalHeight * scale;
  const sessionBottom = topY - sessionHeight;
  const sessionTitleY =
    topY -
    SIMULACRO_VERTICAL_SESSION_PADDING_Y * scale -
    SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT * scale +
    5 * scale;

  context.page.drawRectangle({
    x: scaleX(context, sessionX),
    y: scaleY(context, sessionBottom),
    width: scaleSize(context, sessionWidth),
    height: scaleSize(context, sessionHeight),
    borderColor: rgb(0.12, 0.12, 0.12),
    borderWidth: Math.max(0.28, scaleStroke(context, 0.82)),
  });

  drawTextCentered(context, sessionLayout.session.name, {
    centerX: sessionX + sessionWidth / 2,
    y: sessionTitleY,
    size: 12.6 * scale,
    font: context.boldFont,
    color: rgb(0.08, 0.08, 0.08),
  });

  let runTop =
    topY -
    SIMULACRO_VERTICAL_SESSION_PADDING_Y * scale -
    SIMULACRO_VERTICAL_SESSION_TITLE_HEIGHT * scale -
    SIMULACRO_VERTICAL_SESSION_TITLE_GAP * scale;

  for (const [runIndex, runLayout] of sessionLayout.runs.entries()) {
    drawSimulacroVerticalRun(
      context,
      runLayout,
      runTop,
      sessionX + SIMULACRO_VERTICAL_SESSION_PADDING_X * scale,
      sessionWidth - SIMULACRO_VERTICAL_SESSION_PADDING_X * 2 * scale,
      layoutPlan,
    );

    runTop -= runLayout.naturalHeight * scale;

    if (runIndex < sessionLayout.runs.length - 1) {
      context.page.drawLine({
        start: {
          x: scaleX(
            context,
            sessionX + SIMULACRO_VERTICAL_SESSION_PADDING_X * scale,
          ),
          y: scaleY(
            context,
            runTop - SIMULACRO_VERTICAL_RUN_GAP * scale * 0.45,
          ),
        },
        end: {
          x: scaleX(
            context,
            sessionX +
              sessionWidth -
              SIMULACRO_VERTICAL_SESSION_PADDING_X * scale,
          ),
          y: scaleY(
            context,
            runTop - SIMULACRO_VERTICAL_RUN_GAP * scale * 0.45,
          ),
        },
        thickness: Math.max(0.24, scaleStroke(context, 0.75)),
        color: rgb(0.14, 0.14, 0.14),
      });
      runTop -= SIMULACRO_VERTICAL_RUN_GAP * scale;
    }
  }
}

function drawSimulacroVerticalRun(
  context: SheetRenderContext,
  runLayout: SimulacroVerticalRunLayout,
  topY: number,
  innerX: number,
  innerWidth: number,
  layoutPlan: SimulacroVerticalLayoutPlan,
) {
  const scale = layoutPlan.scale;
  const questionStartX = innerX + SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH * scale;
  const questionCellWidth = runLayout.questionCellWidth * scale;
  const optionLabelCenterX =
    innerX + (SIMULACRO_VERTICAL_OPTION_LABEL_WIDTH * scale) / 2;
  let bandTop = topY;

  for (const [bandIndex, band] of runLayout.bands.entries()) {
    for (
      let questionOffset = 0;
      questionOffset < band.questionCount;
      questionOffset += 1
    ) {
      const globalQuestionNumber = band.questionStart + questionOffset;
      const displayQuestionNumber = band.displayQuestionStart + questionOffset;
      const bubbleCenterX =
        questionStartX +
        questionOffset * questionCellWidth +
        questionCellWidth / 2;

      drawTextCentered(context, String(displayQuestionNumber), {
        centerX: bubbleCenterX,
        y: bandTop - 6.9 * scale,
        size: displayQuestionNumber >= 100 ? 4.2 * scale : 4.9 * scale,
        font: context.boldFont,
        color: rgb(0.12, 0.12, 0.12),
      });

      for (const optionGroup of runLayout.optionGroups) {
        optionGroup.labels.forEach((optionLabel, optionIndex) => {
          const bubbleCenterY =
            bandTop -
            SIMULACRO_VERTICAL_NUMBER_ROW_HEIGHT * scale -
            optionGroup.rowOffset * scale -
            (optionIndex + 0.5) * SIMULACRO_VERTICAL_OPTION_ROW_HEIGHT * scale;

          if (questionOffset === 0) {
            drawTextCentered(context, optionLabel, {
              centerX: optionLabelCenterX,
              y: bubbleCenterY - 1.15 * scale,
              size: 4.9 * scale,
              font: context.boldFont,
              color: rgb(0.26, 0.26, 0.26),
            });
          }

          context.page.drawCircle({
            x: scaleX(context, bubbleCenterX),
            y: scaleY(context, bubbleCenterY),
            size: scaleSize(context, SIMULACRO_VERTICAL_BUBBLE_RADIUS * scale),
            borderColor: rgb(0.14, 0.14, 0.14),
            borderWidth: Math.max(0.2, scaleStroke(context, 0.82)),
          });

          if (
            context.sheet.markedAnswers?.[globalQuestionNumber]?.includes(
              optionLabel,
            )
          ) {
            drawMarkedBubble(
              context,
              bubbleCenterX,
              bubbleCenterY,
              SIMULACRO_VERTICAL_BUBBLE_RADIUS * scale,
            );
          }
        });
      }
    }

    const bandBottom = bandTop - runLayout.bandHeight * scale;

    if (bandIndex < runLayout.bands.length - 1) {
      context.page.drawLine({
        start: {
          x: scaleX(context, innerX),
          y: scaleY(context, bandBottom - 2.2 * scale),
        },
        end: {
          x: scaleX(context, innerX + innerWidth),
          y: scaleY(context, bandBottom - 2.2 * scale),
        },
        thickness: Math.max(0.14, scaleStroke(context, 0.38)),
        color: rgb(0.86, 0.86, 0.86),
      });
    }

    bandTop = bandBottom - SIMULACRO_VERTICAL_BAND_GAP * scale;
  }
}

function drawSimulacroSession(
  context: SheetRenderContext,
  sessionLayout: SimulacroSessionLayout,
  topY: number,
  contentWidth: number,
  layoutPlan: SimulacroLayoutPlan,
) {
  const scale = layoutPlan.scale;
  const sessionX = PAGE_MARGIN;
  const sessionHeight = sessionLayout.naturalHeight * scale;
  const sessionBottom = topY - sessionHeight;

  context.page.drawRectangle({
    x: scaleX(context, sessionX),
    y: scaleY(context, sessionBottom),
    width: scaleSize(context, contentWidth),
    height: scaleSize(context, sessionHeight),
    borderColor: rgb(0.16, 0.16, 0.16),
    borderWidth: Math.max(0.2, scaleStroke(context, 0.7)),
  });

  const titleCenterX = sessionX + contentWidth / 2;
  const titleBaselineY =
    topY -
    SIMULACRO_SESSION_PADDING_Y * scale -
    SIMULACRO_SESSION_TITLE_HEIGHT * scale +
    5 * scale;

  drawTextCentered(context, sessionLayout.session.name, {
    centerX: titleCenterX,
    y: titleBaselineY,
    size: 12.2 * scale,
    font: context.boldFont,
    color: rgb(0.08, 0.08, 0.08),
  });

  let sectionTop =
    topY -
    SIMULACRO_SESSION_PADDING_Y * scale -
    SIMULACRO_SESSION_TITLE_HEIGHT * scale -
    SIMULACRO_SESSION_TITLE_GAP * scale;

  for (const sectionLayout of sessionLayout.sections) {
    drawSimulacroSection(
      context,
      sectionLayout,
      sectionTop,
      sessionX + SIMULACRO_SESSION_PADDING_X * scale,
      contentWidth - SIMULACRO_SESSION_PADDING_X * 2 * scale,
      layoutPlan,
    );

    sectionTop -= sectionLayout.naturalHeight * scale;
    sectionTop -= SIMULACRO_SECTION_GAP * scale;
  }
}

function drawSimulacroSection(
  context: SheetRenderContext,
  sectionLayout: SimulacroSectionLayout,
  topY: number,
  sectionX: number,
  sectionWidth: number,
  layoutPlan: SimulacroLayoutPlan,
) {
  const scale = layoutPlan.scale;
  const sectionHeight = sectionLayout.naturalHeight * scale;
  const sectionBottom = topY - sectionHeight;

  context.page.drawRectangle({
    x: scaleX(context, sectionX),
    y: scaleY(context, sectionBottom),
    width: scaleSize(context, sectionWidth),
    height: scaleSize(context, sectionHeight),
    borderColor: rgb(0.84, 0.84, 0.84),
    borderWidth: Math.max(0.14, scaleStroke(context, 0.55)),
  });

  const innerX = sectionX + SIMULACRO_SECTION_PADDING_X * scale;
  const innerWidth = sectionWidth - SIMULACRO_SECTION_PADDING_X * 2 * scale;
  const sectionTitleY =
    topY -
    SIMULACRO_SECTION_PADDING_Y * scale -
    SIMULACRO_SECTION_TITLE_HEIGHT * scale +
    3.5 * scale;

  drawText(context, sectionLayout.section.name, {
    x: innerX,
    y: sectionTitleY,
    size: 9.2 * scale,
    font: context.boldFont,
    color: rgb(0.1, 0.1, 0.1),
    maxWidth: innerWidth * 0.66,
  });

  const sectionMeta = `Preguntas ${sectionLayout.section.displayQuestionStart}-${sectionLayout.section.displayQuestionEnd} | Opciones ${sectionLayout.section.optionLabels.join(', ')}`;
  const sectionMetaWidth = context.regularFont.widthOfTextAtSize(
    sectionMeta,
    6.1 * scale,
  );

  drawText(context, sectionMeta, {
    x: Math.max(
      innerX + innerWidth * 0.34,
      sectionX + sectionWidth - sectionMetaWidth - 12 * scale,
    ),
    y: sectionTitleY + 0.5 * scale,
    size: 6.1 * scale,
    font: context.regularFont,
    color: rgb(0.36, 0.36, 0.36),
    maxWidth: innerWidth * 0.62,
  });

  let bandTop =
    topY -
    SIMULACRO_SECTION_PADDING_Y * scale -
    SIMULACRO_SECTION_TITLE_HEIGHT * scale -
    SIMULACRO_SECTION_TITLE_GAP * scale;
  const optionLabelCenterX =
    innerX + (SIMULACRO_OPTION_LABEL_WIDTH * scale) / 2;
  const questionStartX = innerX + SIMULACRO_OPTION_LABEL_WIDTH * scale;
  const questionCellWidth = sectionLayout.questionCellWidth * scale;

  for (const [bandIndex, band] of sectionLayout.bands.entries()) {
    for (
      let questionOffset = 0;
      questionOffset < band.questionCount;
      questionOffset += 1
    ) {
      const globalQuestionNumber = band.questionStart + questionOffset;
      const displayQuestionNumber = band.displayQuestionStart + questionOffset;
      const bubbleCenterX =
        questionStartX +
        questionOffset * questionCellWidth +
        questionCellWidth / 2;
      const questionLabel = String(displayQuestionNumber);

      drawTextCentered(context, questionLabel, {
        centerX: bubbleCenterX,
        y: bandTop - 6.5 * scale,
        size: displayQuestionNumber >= 100 ? 4.1 * scale : 4.8 * scale,
        font: context.boldFont,
        color: rgb(0.12, 0.12, 0.12),
      });

      sectionLayout.section.optionLabels.forEach((optionLabel, optionIndex) => {
        const bubbleCenterY =
          bandTop -
          SIMULACRO_NUMBER_ROW_HEIGHT * scale -
          (optionIndex + 0.5) * SIMULACRO_OPTION_ROW_HEIGHT * scale;

        if (questionOffset === 0) {
          drawTextCentered(context, optionLabel, {
            centerX: optionLabelCenterX,
            y: bubbleCenterY - 1.2 * scale,
            size: 4.8 * scale,
            font: context.boldFont,
            color: rgb(0.26, 0.26, 0.26),
          });
        }

        context.page.drawCircle({
          x: scaleX(context, bubbleCenterX),
          y: scaleY(context, bubbleCenterY),
          size: scaleSize(context, SIMULACRO_BUBBLE_RADIUS * scale),
          borderColor: rgb(0.14, 0.14, 0.14),
          borderWidth: Math.max(0.2, scaleStroke(context, 0.8 * scale)),
        });

        if (
          context.sheet.markedAnswers?.[globalQuestionNumber]?.includes(
            optionLabel,
          )
        ) {
          drawMarkedBubble(
            context,
            bubbleCenterX,
            bubbleCenterY,
            SIMULACRO_BUBBLE_RADIUS * scale,
          );
        }
      });
    }

    const bandBottom = bandTop - sectionLayout.bandHeight * scale;

    if (bandIndex < sectionLayout.bands.length - 1) {
      context.page.drawLine({
        start: {
          x: scaleX(context, innerX),
          y: scaleY(context, bandBottom - 2.5 * scale),
        },
        end: {
          x: scaleX(
            context,
            sectionX + sectionWidth - SIMULACRO_SECTION_PADDING_X * scale,
          ),
          y: scaleY(context, bandBottom - 2.5 * scale),
        },
        thickness: Math.max(0.12, scaleStroke(context, 0.35)),
        color: rgb(0.9, 0.9, 0.9),
      });
    }

    bandTop = bandBottom - SIMULACRO_BAND_GAP * scale;
  }
}

function drawMarkedBubble(
  context: SheetRenderContext,
  centerX: number,
  centerY: number,
  radius: number,
) {
  context.page.drawCircle({
    x: scaleX(context, centerX - 0.15),
    y: scaleY(context, centerY + 0.08),
    size: scaleSize(context, radius * 0.92),
    color: rgb(0.08, 0.08, 0.08),
  });
  context.page.drawCircle({
    x: scaleX(context, centerX - 0.45),
    y: scaleY(context, centerY + 0.24),
    size: scaleSize(context, radius * 0.66),
    color: rgb(0.04, 0.04, 0.04),
  });
  context.page.drawLine({
    start: {
      x: scaleX(context, centerX - radius * 0.7),
      y: scaleY(context, centerY - radius * 0.28),
    },
    end: {
      x: scaleX(context, centerX + radius * 0.62),
      y: scaleY(context, centerY + radius * 0.42),
    },
    thickness: Math.max(0.28, scaleStroke(context, 0.85)),
    color: rgb(0.01, 0.01, 0.01),
  });
}

function drawText(
  context: SheetRenderContext,
  value: string,
  input: {
    x: number;
    y: number;
    size: number;
    font: PDFFont;
    color: ReturnType<typeof rgb>;
    maxWidth?: number;
  },
) {
  context.page.drawText(value, {
    x: scaleX(context, input.x),
    y: scaleY(context, input.y),
    size: scaleFont(context, input.size),
    font: input.font,
    color: input.color,
    ...(input.maxWidth ? { maxWidth: scaleSize(context, input.maxWidth) } : {}),
  });
}

function drawTextCentered(
  context: SheetRenderContext,
  value: string,
  input: {
    centerX: number;
    y: number;
    size: number;
    font: PDFFont;
    color: ReturnType<typeof rgb>;
  },
) {
  const textWidth = input.font.widthOfTextAtSize(value, input.size);

  drawText(context, value, {
    x: input.centerX - textWidth / 2,
    y: input.y,
    size: input.size,
    font: input.font,
    color: input.color,
  });
}

function scaleX(context: SheetRenderContext, value: number): number {
  return (
    context.placement.x + (value / BASE_PAGE_WIDTH) * context.placement.width
  );
}

function scaleY(context: SheetRenderContext, value: number): number {
  return (
    context.placement.y + (value / BASE_PAGE_HEIGHT) * context.placement.height
  );
}

function scaleSize(context: SheetRenderContext, value: number): number {
  return (value / BASE_PAGE_WIDTH) * context.placement.width;
}

function scaleFont(context: SheetRenderContext, value: number): number {
  return Math.max(2.6, scaleSize(context, value));
}

function scaleStroke(context: SheetRenderContext, value: number): number {
  return Math.max(0.08, scaleSize(context, value));
}

function resolveTextSizeToFitWidth(
  value: string,
  font: PDFFont,
  preferredSize: number,
  maxWidth: number,
  minSize: number,
): number {
  let fontSize = preferredSize;

  while (
    fontSize > minSize &&
    font.widthOfTextAtSize(value, fontSize) > maxWidth
  ) {
    fontSize -= 0.5;
  }

  return fontSize;
}

function buildStudentName(sheet: ExamSheetItem): string {
  return [sheet.student.firstName, sheet.student.lastName]
    .filter(Boolean)
    .join(' ');
}

function isSimulacroExam(exam: BuildExamSheetsPdfInput['exam']): boolean {
  return (
    exam.type === 'SIMULACRO_ICFES' ||
    exam.templateType === 'SIMULACRO_ICFES_V1' ||
    exam.templateType === 'SIMULACRO_ICFES_V2_VERTICAL'
  );
}

function isSimulacroVerticalExam(
  exam: BuildExamSheetsPdfInput['exam'],
): boolean {
  return exam.templateType === 'SIMULACRO_ICFES_V2_VERTICAL';
}

export function resolveSheetIdentifierFormat(
  value: SheetIdentifierFormat | 'barcode' | null | undefined,
  templateType?: string | null,
): SheetIdentifierFormat {
  const normalizedValue = value?.toString().trim().toLowerCase();
  const requestedFormat: SheetIdentifierFormat =
    normalizedValue === 'qr' ? 'qr' : 'code39';

  if (
    requestedFormat === 'qr' &&
    templateType !== ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL
  ) {
    return 'code39';
  }

  return requestedFormat;
}

export function buildExamSheetBarcodeValue(
  sheetId: string,
  templateType?: string | null,
): string {
  const normalizedSheetId = sheetId.trim().toUpperCase();
  const normalizedTemplateType = (templateType ?? 'STANDARD_V1')
    .toString()
    .trim()
    .toUpperCase();
  const hashLength =
    normalizedTemplateType === 'SIMULACRO_ICFES_V2_VERTICAL'
      ? EXAM_SHEET_BARCODE_HASH_LENGTH_VERTICAL_V2
      : EXAM_SHEET_BARCODE_HASH_LENGTH;
  const compactSuffix = createHash('sha1')
    .update(normalizedSheetId)
    .digest('hex')
    .toUpperCase()
    .slice(0, hashLength);

  return `${EXAM_SHEET_BARCODE_PREFIX}${compactSuffix}`;
}

function buildSheetBarcodeValue(
  sheet: ExamSheetItem,
  templateType?: string | null,
): string {
  return buildExamSheetBarcodeValue(sheet.id, templateType);
}

export function resolveQrFieldLayout(
  input: Pick<
    IdentifierFieldInput,
    'x' | 'y' | 'width' | 'height' | 'barcodeInsetBottom' | 'barcodeInsetTop'
  >,
): QrFieldLayout {
  const leftInset = 8;
  const rightInset = 10;
  const valueGap = 12;
  const barcodeInsetBottom = input.barcodeInsetBottom ?? 8;
  const barcodeInsetTop = input.barcodeInsetTop ?? 12;
  const availableHeight = Math.max(
    0,
    input.height - barcodeInsetBottom - barcodeInsetTop,
  );
  const qrSize = Math.min(availableHeight, Math.max(20, input.width * 0.16));
  const qrX = input.x + leftInset;
  const qrY =
    input.y + barcodeInsetBottom + Math.max(0, (availableHeight - qrSize) / 2);
  const valueX = qrX + qrSize + valueGap;
  const valueMaxWidth = Math.max(
    42,
    input.x + input.width - rightInset - valueX,
  );
  const valueY =
    input.y + barcodeInsetBottom + Math.max(0, (availableHeight - 10) / 2);

  return {
    qrX,
    qrY,
    qrSize,
    valueX,
    valueY,
    valueMaxWidth,
  };
}

function getOptionLabels(optionsCount: number): string[] {
  return ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].slice(0, optionsCount);
}

function drawQrIdentifier(
  context: SheetRenderContext,
  input: Pick<
    IdentifierFieldInput,
    | 'x'
    | 'y'
    | 'width'
    | 'height'
    | 'barcodeValue'
    | 'barcodeInsetBottom'
    | 'barcodeInsetTop'
  >,
) {
  const layout = resolveQrFieldLayout(input);
  const valueSize = resolveTextSizeToFitWidth(
    input.barcodeValue,
    context.boldFont,
    10,
    layout.valueMaxWidth,
    7.5,
  );

  drawQrCode(context, {
    x: layout.qrX,
    y: layout.qrY,
    size: layout.qrSize,
    value: input.barcodeValue,
  });

  drawText(context, input.barcodeValue, {
    x: layout.valueX,
    y: layout.valueY,
    size: valueSize,
    font: context.boldFont,
    color: rgb(0.08, 0.08, 0.08),
    maxWidth: layout.valueMaxWidth,
  });
}

function drawQrCode(
  context: SheetRenderContext,
  input: {
    x: number;
    y: number;
    size: number;
    value: string;
  },
) {
  const qrModules = addQrQuietZone(buildQrCodeMatrix(input.value));
  const moduleSize = input.size / qrModules.length;

  context.page.drawRectangle({
    x: scaleX(context, input.x),
    y: scaleY(context, input.y),
    width: scaleSize(context, input.size),
    height: scaleSize(context, input.size),
    color: rgb(1, 1, 1),
  });

  for (let row = 0; row < qrModules.length; row += 1) {
    for (let column = 0; column < qrModules[row].length; column += 1) {
      if (!qrModules[row][column]) {
        continue;
      }

      context.page.drawRectangle({
        x: scaleX(context, input.x + column * moduleSize),
        y: scaleY(context, input.y + input.size - (row + 1) * moduleSize),
        width: scaleSize(context, moduleSize),
        height: scaleSize(context, moduleSize),
        color: rgb(0, 0, 0),
      });
    }
  }
}

function drawCode39Barcode(
  context: SheetRenderContext,
  input: {
    x: number;
    y: number;
    width: number;
    height: number;
    value: string;
  },
) {
  const normalizedValue = input.value.trim().toUpperCase();

  if (!normalizedValue || !CODE39_PATTERNS['*']) {
    return;
  }

  const encodedValue = `*${normalizedValue}*`;
  const narrowUnit = resolveCode39NarrowUnit(encodedValue, input.width);
  const wideUnit = narrowUnit * 2.2;
  const quietZone = narrowUnit * 10;
  const barcodeHeight = Math.max(8, input.height);

  let currentX = input.x + quietZone;

  for (const character of encodedValue) {
    const pattern = CODE39_PATTERNS[character];

    if (!pattern) {
      continue;
    }

    for (let index = 0; index < pattern.length; index += 1) {
      const width = pattern[index] === 'w' ? wideUnit : narrowUnit;
      const isBar = index % 2 === 0;

      if (isBar) {
        context.page.drawRectangle({
          x: scaleX(context, currentX),
          y: scaleY(context, input.y),
          width: scaleSize(context, width),
          height: scaleSize(context, barcodeHeight),
          color: rgb(0, 0, 0),
        });
      }

      currentX += width;
    }

    currentX += narrowUnit;
  }
}

function resolveCode39NarrowUnit(
  encodedValue: string,
  maxWidth: number,
): number {
  const totalUnits = encodedValue.split('').reduce((sum, character) => {
    const pattern = CODE39_PATTERNS[character];

    if (!pattern) {
      return sum;
    }

    const patternUnits = pattern.split('').reduce((patternSum, token) => {
      return patternSum + (token === 'w' ? 2.2 : 1);
    }, 0);

    return sum + patternUnits + 1;
  }, 0);

  const quietZoneUnits = 20;
  return Math.max(0.48, (maxWidth / (totalUnits + quietZoneUnits)) * 0.98);
}

const CODE39_PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

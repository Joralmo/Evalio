import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import type { ExamSheetItem } from './exams.types';

interface BuildExamSheetsPdfInput {
  exam: {
    id: string;
    title: string;
    totalQuestions: number;
    optionsCount: number;
  };
  sheets: ExamSheetItem[];
}

interface SheetPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SheetRenderContext {
  page: PDFPage;
  exam: BuildExamSheetsPdfInput['exam'];
  sheet: ExamSheetItem;
  sheetNumber: number;
  totalSheets: number;
  regularFont: PDFFont;
  boldFont: PDFFont;
  placement: SheetPlacement;
}

const BASE_PAGE_WIDTH = PageSizes.A4[0];
const BASE_PAGE_HEIGHT = PageSizes.A4[1];

const PAGE_MARGIN = 36;
const REFERENCE_MARK_SIZE = 12;
const REFERENCE_MARK_OFFSET = 20;
const HEADER_TOP_OFFSET = 52;
const FIELD_HEIGHT = 34;
const FIELD_GAP = 10;
const GRID_BOTTOM_MARGIN = 50;
const HEADER_LEFT_INSET = 26;
const SHEET_BARCODE_FIELD_HEIGHT = 46;

const COMPACT_PAGE_MARGIN = 20;
const COMPACT_COLUMN_GAP = 18;
const COMPACT_ROW_GAP = 10;
const COMPACT_ROWS = 3;
const COMPACT_COLUMNS = 2;
const COMPACT_SHEETS_PER_PAGE = COMPACT_ROWS * COMPACT_COLUMNS;

export async function buildExamSheetsPdf(
  input: BuildExamSheetsPdfInput,
): Promise<Uint8Array> {
  const pdfDocument = await PDFDocument.create();
  const regularFont = await pdfDocument.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDocument.embedFont(StandardFonts.HelveticaBold);

  if (input.exam.totalQuestions === 20) {
    drawCompactTwentyQuestionSheets(
      pdfDocument,
      input,
      regularFont,
      boldFont,
    );
  } else {
    drawStandardSheets(pdfDocument, input, regularFont, boldFont);
  }

  return pdfDocument.save();
}

function drawCompactTwentyQuestionSheets(
  pdfDocument: PDFDocument,
  input: BuildExamSheetsPdfInput,
  regularFont: PDFFont,
  boldFont: PDFFont,
) {
  for (
    let sheetIndex = 0;
    sheetIndex < input.sheets.length;
    sheetIndex += COMPACT_SHEETS_PER_PAGE
  ) {
    const page = pdfDocument.addPage(PageSizes.A4);
    const placements = buildCompactPlacements(page.getWidth(), page.getHeight());
    const pageSheets = input.sheets.slice(
      sheetIndex,
      sheetIndex + COMPACT_SHEETS_PER_PAGE,
    );

    pageSheets.forEach((sheet, placementIndex) => {
      drawSheet({
        page,
        exam: input.exam,
        sheet,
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
    const page = pdfDocument.addPage(PageSizes.A4);

    drawSheet({
      page,
      exam: input.exam,
      sheet,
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

function buildCompactPlacements(
  pageWidth: number,
  pageHeight: number,
): SheetPlacement[] {
  const availableHeight =
    pageHeight -
    COMPACT_PAGE_MARGIN * 2 -
    COMPACT_ROW_GAP * (COMPACT_ROWS - 1);
  const sheetHeight = availableHeight / COMPACT_ROWS;
  const sheetWidth = (sheetHeight * BASE_PAGE_WIDTH) / BASE_PAGE_HEIGHT;
  const totalWidth =
    sheetWidth * COMPACT_COLUMNS +
    COMPACT_COLUMN_GAP * (COMPACT_COLUMNS - 1);
  const startX = (pageWidth - totalWidth) / 2;
  const placements: SheetPlacement[] = [];

  for (let row = 0; row < COMPACT_ROWS; row += 1) {
    for (let column = 0; column < COMPACT_COLUMNS; column += 1) {
      placements.push({
        x: startX + column * (sheetWidth + COMPACT_COLUMN_GAP),
        y:
          pageHeight -
          COMPACT_PAGE_MARGIN -
          (row + 1) * sheetHeight -
          row * COMPACT_ROW_GAP,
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
    barcodeValue: buildSheetBarcodeValue(context.sheet),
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
  input: {
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    barcodeValue: string;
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

  drawCode39Barcode(context, {
    x: input.x + 8,
    y: input.y + 8,
    width: input.width - 16,
    height: input.height - 20,
    value: input.barcodeValue,
  });
}

function drawAnswerGrid(
  context: SheetRenderContext,
  gridTop: number,
) {
  const columnCount = context.exam.totalQuestions === 20 ? 2 : 3;
  const questionsPerColumn = Math.ceil(context.exam.totalQuestions / columnCount);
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

    getOptionLabels(context.exam.optionsCount).forEach((option, optionIndex) => {
      const bubbleCenterX = bubbleStartX + optionIndex * bubbleGap;
      drawText(context, option, {
        x: bubbleCenterX - 2.5,
        y: gridTop - 15,
        size: 8,
        font: context.boldFont,
        color: rgb(0.12, 0.12, 0.12),
      });
    });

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

function scaleX(context: SheetRenderContext, value: number): number {
  return context.placement.x + (value / BASE_PAGE_WIDTH) * context.placement.width;
}

function scaleY(context: SheetRenderContext, value: number): number {
  return context.placement.y + (value / BASE_PAGE_HEIGHT) * context.placement.height;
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

function buildSheetBarcodeValue(sheet: ExamSheetItem): string {
  return sheet.id.toUpperCase();
}

function getOptionLabels(optionsCount: number): string[] {
  return ['A', 'B', 'C', 'D', 'E'].slice(0, optionsCount);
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
  '$': 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

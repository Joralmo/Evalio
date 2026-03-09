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

const PAGE_MARGIN = 36;
const REFERENCE_MARK_SIZE = 12;
const REFERENCE_MARK_OFFSET = 20;
const HEADER_TOP_OFFSET = 54;
const FIELD_HEIGHT = 38;
const FIELD_GAP = 10;
const GRID_TOP_OFFSET = 222;
const GRID_BOTTOM_MARGIN = 76;

export async function buildExamSheetsPdf(
  input: BuildExamSheetsPdfInput,
): Promise<Uint8Array> {
  const pdfDocument = await PDFDocument.create();
  const regularFont = await pdfDocument.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDocument.embedFont(StandardFonts.HelveticaBold);

  for (const [index, sheet] of input.sheets.entries()) {
    const page = pdfDocument.addPage(PageSizes.A4);
    const { width, height } = page.getSize();

    drawReferenceMarks(page, width, height);
    drawPageFrame(page, width, height);
    drawHeader(
      page,
      width,
      height,
      input.exam,
      sheet,
      index + 1,
      input.sheets.length,
      regularFont,
      boldFont,
    );
    drawAnswerGrid(
      page,
      width,
      height,
      input.exam.totalQuestions,
      input.exam.optionsCount,
      regularFont,
      boldFont,
    );
  }

  return pdfDocument.save();
}

function drawReferenceMarks(
  page: PDFPage,
  pageWidth: number,
  pageHeight: number,
) {
  const positions = [
    {
      x: REFERENCE_MARK_OFFSET,
      y: pageHeight - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
    },
    {
      x: pageWidth - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
      y: pageHeight - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
    },
    {
      x: REFERENCE_MARK_OFFSET,
      y: REFERENCE_MARK_OFFSET,
    },
    {
      x: pageWidth - REFERENCE_MARK_OFFSET - REFERENCE_MARK_SIZE,
      y: REFERENCE_MARK_OFFSET,
    },
  ];

  for (const position of positions) {
    page.drawRectangle({
      x: position.x,
      y: position.y,
      width: REFERENCE_MARK_SIZE,
      height: REFERENCE_MARK_SIZE,
      color: rgb(0, 0, 0),
    });
  }
}

function drawPageFrame(page: PDFPage, pageWidth: number, pageHeight: number) {
  page.drawRectangle({
    x: PAGE_MARGIN,
    y: PAGE_MARGIN,
    width: pageWidth - PAGE_MARGIN * 2,
    height: pageHeight - PAGE_MARGIN * 2,
    borderColor: rgb(0.1, 0.1, 0.1),
    borderWidth: 1,
  });
}

function drawHeader(
  page: PDFPage,
  pageWidth: number,
  pageHeight: number,
  exam: BuildExamSheetsPdfInput['exam'],
  sheet: ExamSheetItem,
  currentPage: number,
  totalPages: number,
  regularFont: PDFFont,
  boldFont: PDFFont,
) {
  const headerTop = pageHeight - HEADER_TOP_OFFSET;
  const contentWidth = pageWidth - PAGE_MARGIN * 2;

  page.drawText('EVALIO OMR SHEET', {
    x: PAGE_MARGIN + 4,
    y: headerTop,
    size: 15,
    font: boldFont,
    color: rgb(0.08, 0.08, 0.08),
  });

  page.drawText(`Page ${currentPage} of ${totalPages}`, {
    x: pageWidth - PAGE_MARGIN - 86,
    y: headerTop + 1,
    size: 9,
    font: regularFont,
    color: rgb(0.2, 0.2, 0.2),
  });

  page.drawText(exam.title, {
    x: PAGE_MARGIN + 4,
    y: headerTop - 22,
    size: 12,
    font: boldFont,
    color: rgb(0.12, 0.12, 0.12),
  });

  const firstRowY = headerTop - 74;
  const secondRowY = firstRowY - FIELD_HEIGHT - FIELD_GAP;
  const leftWidth = contentWidth * 0.64;
  const rightWidth = contentWidth - leftWidth - FIELD_GAP;

  drawFieldBox(page, regularFont, boldFont, {
    x: PAGE_MARGIN,
    y: firstRowY,
    width: leftWidth,
    height: FIELD_HEIGHT,
    label: 'STUDENT',
    value: buildStudentName(sheet),
  });

  drawFieldBox(page, regularFont, boldFont, {
    x: PAGE_MARGIN + leftWidth + FIELD_GAP,
    y: firstRowY,
    width: rightWidth,
    height: FIELD_HEIGHT,
    label: 'STUDENT CODE',
    value: sheet.student.studentCode,
  });

  drawFieldBox(page, regularFont, boldFont, {
    x: PAGE_MARGIN,
    y: secondRowY,
    width: (contentWidth - FIELD_GAP * 2) / 3,
    height: FIELD_HEIGHT,
    label: 'EXAM ID',
    value: exam.id,
  });

  drawFieldBox(page, regularFont, boldFont, {
    x: PAGE_MARGIN + (contentWidth - FIELD_GAP * 2) / 3 + FIELD_GAP,
    y: secondRowY,
    width: (contentWidth - FIELD_GAP * 2) / 3,
    height: FIELD_HEIGHT,
    label: 'SHEET ID',
    value: sheet.uniquePrintCode,
    valueSize: 8,
  });

  drawFieldBox(page, regularFont, boldFont, {
    x: PAGE_MARGIN + ((contentWidth - FIELD_GAP * 2) / 3) * 2 + FIELD_GAP * 2,
    y: secondRowY,
    width: (contentWidth - FIELD_GAP * 2) / 3,
    height: FIELD_HEIGHT,
    label: 'FORMAT',
    value: `${exam.totalQuestions} QUESTIONS / ${exam.optionsCount} OPTIONS`,
    valueSize: 9,
  });

  page.drawText(
    'Mark one option per question. Keep the page flat and inside the frame.',
    {
      x: PAGE_MARGIN + 2,
      y: secondRowY - 18,
      size: 8.5,
      font: regularFont,
      color: rgb(0.24, 0.24, 0.24),
    },
  );
}

function drawFieldBox(
  page: PDFPage,
  regularFont: PDFFont,
  boldFont: PDFFont,
  input: {
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    value: string;
    valueSize?: number;
  },
) {
  page.drawRectangle({
    x: input.x,
    y: input.y,
    width: input.width,
    height: input.height,
    borderColor: rgb(0.18, 0.18, 0.18),
    borderWidth: 0.8,
  });

  page.drawText(input.label, {
    x: input.x + 8,
    y: input.y + input.height - 12,
    size: 7,
    font: regularFont,
    color: rgb(0.35, 0.35, 0.35),
  });

  page.drawText(input.value, {
    x: input.x + 8,
    y: input.y + 11,
    size: input.valueSize ?? 10,
    font: boldFont,
    color: rgb(0.08, 0.08, 0.08),
    maxWidth: input.width - 16,
  });
}

function drawAnswerGrid(
  page: PDFPage,
  pageWidth: number,
  pageHeight: number,
  totalQuestions: number,
  optionsCount: number,
  regularFont: PDFFont,
  boldFont: PDFFont,
) {
  const columnCount = totalQuestions === 20 ? 2 : 3;
  const questionsPerColumn = Math.ceil(totalQuestions / columnCount);
  const columnGap = 16;
  const usableWidth = pageWidth - PAGE_MARGIN * 2;
  const columnWidth =
    (usableWidth - columnGap * (columnCount - 1)) / columnCount;
  const gridTop = pageHeight - GRID_TOP_OFFSET;
  const gridBottom = GRID_BOTTOM_MARGIN;
  const columnHeaderHeight = 24;
  const rowCount = Math.ceil(totalQuestions / columnCount);
  const rowHeight = Math.max(
    18,
    Math.min(
      24,
      Math.floor((gridTop - gridBottom - columnHeaderHeight) / rowCount),
    ),
  );

  for (let columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
    const startQuestion = columnIndex * questionsPerColumn + 1;
    const endQuestion = Math.min(
      totalQuestions,
      startQuestion + questionsPerColumn - 1,
    );

    if (startQuestion > totalQuestions) {
      continue;
    }

    const columnX = PAGE_MARGIN + columnIndex * (columnWidth + columnGap);
    const bubbleStartX = columnX + 39;
    const bubbleGap = Math.min(22, (columnWidth - 42) / optionsCount);

    page.drawRectangle({
      x: columnX,
      y: gridBottom,
      width: columnWidth,
      height: gridTop - gridBottom,
      borderColor: rgb(0.82, 0.82, 0.82),
      borderWidth: 0.6,
    });

    page.drawText('Q', {
      x: columnX + 8,
      y: gridTop - 15,
      size: 8,
      font: boldFont,
      color: rgb(0.12, 0.12, 0.12),
    });

    getOptionLabels(optionsCount).forEach((option, optionIndex) => {
      const bubbleCenterX = bubbleStartX + optionIndex * bubbleGap;
      page.drawText(option, {
        x: bubbleCenterX - 2.5,
        y: gridTop - 15,
        size: 8,
        font: boldFont,
        color: rgb(0.12, 0.12, 0.12),
      });
    });

    page.drawLine({
      start: { x: columnX, y: gridTop - columnHeaderHeight },
      end: { x: columnX + columnWidth, y: gridTop - columnHeaderHeight },
      thickness: 0.8,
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

      page.drawText(String(questionNumber).padStart(2, '0'), {
        x: columnX + 6,
        y: centerY - 4,
        size: 8,
        font: regularFont,
        color: rgb(0.16, 0.16, 0.16),
      });

      for (let optionIndex = 0; optionIndex < optionsCount; optionIndex += 1) {
        const bubbleCenterX = bubbleStartX + optionIndex * bubbleGap;
        page.drawCircle({
          x: bubbleCenterX,
          y: centerY,
          size: 6.4,
          borderColor: rgb(0.15, 0.15, 0.15),
          borderWidth: 0.9,
        });
      }

      if (questionNumber < endQuestion) {
        page.drawLine({
          start: { x: columnX + 4, y: centerY - rowHeight / 2 + 2 },
          end: { x: columnX + columnWidth - 4, y: centerY - rowHeight / 2 + 2 },
          thickness: 0.35,
          color: rgb(0.9, 0.9, 0.9),
        });
      }
    }
  }
}

function buildStudentName(sheet: ExamSheetItem): string {
  return [sheet.student.firstName, sheet.student.lastName]
    .filter(Boolean)
    .join(' ');
}

function getOptionLabels(optionsCount: number): string[] {
  return ['A', 'B', 'C', 'D', 'E'].slice(0, optionsCount);
}

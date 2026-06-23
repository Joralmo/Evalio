import {
  AnswerOption,
  ExamSheetStatus,
  ExamTemplateType,
  ExamType,
} from '@prisma/client';
import { PDFDocument, PageSizes } from 'pdf-lib';
import {
  buildCompactPlacements,
  buildExamSheetBarcodeValue,
  buildExamSheetsPdf,
  buildSimulacroLayoutPlan,
  LETTER_4_UP_COMPACT_LAYOUT,
  type RenderableExamSheetItem,
  resolveQrFieldLayout,
  resolveSheetIdentifierFormat,
} from './exam-sheets-pdf.builder';
import {
  buildSimulacroVerticalLayoutPlan,
  resolveSimulacroVerticalAvailableHeight,
  resolveSimulacroVerticalContentWidth,
} from './simulacro-icfes-vertical-layout';

const PRINT_SAFE_MARGIN = 18;

describe('buildExamSheetsPdf', () => {
  it('uses the Letter 4-up compact layout for 20-question exams', async () => {
    const pdfBytes = await buildExamSheetsPdf({
      exam: {
        id: 'exam-20',
        title: 'Examen compacto',
        totalQuestions: 20,
        optionsCount: 4,
      },
      sheets: createSheets(5),
    });

    const pdf = await PDFDocument.load(pdfBytes);
    const firstPage = pdf.getPage(0);
    const { width, height } = firstPage.getSize();

    expect(pdf.getPageCount()).toBe(2);
    expect(width).toBe(PageSizes.Letter[0]);
    expect(height).toBe(PageSizes.Letter[1]);
  });

  it('keeps compact placements inside the printable page bounds', () => {
    const [pageWidth, pageHeight] = LETTER_4_UP_COMPACT_LAYOUT.pageSize;
    const placements = buildCompactPlacements(
      pageWidth,
      pageHeight,
      LETTER_4_UP_COMPACT_LAYOUT,
    );

    expect(placements).toHaveLength(4);

    for (const placement of placements) {
      expect(placement.x).toBeGreaterThanOrEqual(PRINT_SAFE_MARGIN);
      expect(placement.y).toBeGreaterThanOrEqual(PRINT_SAFE_MARGIN);
      expect(placement.x + placement.width).toBeLessThanOrEqual(
        pageWidth - PRINT_SAFE_MARGIN,
      );
      expect(placement.y + placement.height).toBeLessThanOrEqual(
        pageHeight - PRINT_SAFE_MARGIN,
      );
    }
  });

  it('renders filled compact sheets without regressing prefilled answers', async () => {
    const blankPdfBytes = await buildExamSheetsPdf({
      exam: {
        id: 'exam-20',
        title: 'Examen compacto',
        totalQuestions: 20,
        optionsCount: 4,
      },
      sheets: [createSheet(1)],
    });
    const filledPdfBytes = await buildExamSheetsPdf({
      exam: {
        id: 'exam-20',
        title: 'Examen compacto',
        totalQuestions: 20,
        optionsCount: 4,
      },
      sheets: [
        createSheet(1, {
          1: [AnswerOption.A],
          2: [AnswerOption.B],
          3: [AnswerOption.C],
          4: [AnswerOption.D],
        }),
      ],
    });

    const pdf = await PDFDocument.load(filledPdfBytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(filledPdfBytes.length).toBeGreaterThan(blankPdfBytes.length);
  });

  it('renders simulacro sheets on a single A4 page per student', async () => {
    const pdfBytes = await buildExamSheetsPdf({
      exam: createSimulacroExam(),
      sheets: createSheets(2),
    });

    const pdf = await PDFDocument.load(pdfBytes);
    const firstPage = pdf.getPage(0);
    const { width, height } = firstPage.getSize();

    expect(pdf.getPageCount()).toBe(2);
    expect(width).toBe(PageSizes.A4[0]);
    expect(height).toBe(PageSizes.A4[1]);
  });

  it('builds a simulacro layout plan that covers every question inside the available height', () => {
    const exam = createSimulacroExam();
    const contentWidth = PageSizes.A4[0] - 72;
    const contentHeight = 560;
    const layoutPlan = buildSimulacroLayoutPlan(
      exam.sessionConfig,
      contentWidth,
      contentHeight,
    );

    const renderedHeight = layoutPlan.totalNaturalHeight * layoutPlan.scale;
    const coveredQuestions = layoutPlan.sessions.reduce((sum, session) => {
      return (
        sum +
        session.sections.reduce((sectionSum, section) => {
          return (
            sectionSum +
            section.bands.reduce(
              (bandSum, band) => bandSum + band.questionCount,
              0,
            )
          );
        }, 0)
      );
    }, 0);

    expect(layoutPlan.sessions).toHaveLength(2);
    expect(layoutPlan.questionColumns).toBeGreaterThan(20);
    expect(renderedHeight).toBeLessThanOrEqual(contentHeight);
    expect(coveredQuestions).toBe(exam.totalQuestions);
  });

  it('renders filled simulacro sheets without losing marks in sections with up to H', async () => {
    const blankPdfBytes = await buildExamSheetsPdf({
      exam: createSimulacroExam(),
      sheets: [createSheet(1)],
    });
    const filledPdfBytes = await buildExamSheetsPdf({
      exam: createSimulacroExam(),
      sheets: [
        createSheet(1, {
          1: [AnswerOption.B],
          26: [AnswerOption.D],
          51: [AnswerOption.C],
          81: [AnswerOption.G],
          84: [AnswerOption.H],
          130: [AnswerOption.A],
          131: [AnswerOption.C],
          223: [AnswerOption.B],
        }),
      ],
    });

    const pdf = await PDFDocument.load(filledPdfBytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(filledPdfBytes.length).toBeGreaterThan(blankPdfBytes.length);
  });

  it('renders vertical simulacro sheets on a single A4 page per student', async () => {
    const pdfBytes = await buildExamSheetsPdf({
      exam: createSimulacroExam({
        templateType: ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
      }),
      sheets: createSheets(2),
    });

    const pdf = await PDFDocument.load(pdfBytes);
    const firstPage = pdf.getPage(0);
    const { width, height } = firstPage.getSize();

    expect(pdf.getPageCount()).toBe(2);
    expect(width).toBe(PageSizes.A4[0]);
    expect(height).toBe(PageSizes.A4[1]);
  });

  it('builds a vertical simulacro layout plan that keeps all questions inside a safe page fit', () => {
    const exam = createSimulacroExam({
      templateType: ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
    });
    const layoutPlan = buildSimulacroVerticalLayoutPlan(
      exam.sessionConfig,
      resolveSimulacroVerticalContentWidth(),
      resolveSimulacroVerticalAvailableHeight(),
    );
    const expectedBubbleCount = exam.sessionConfig.sessions.reduce(
      (sum, session) =>
        sum +
        session.sections.reduce(
          (sessionSum, section) =>
            sessionSum + section.questionCount * section.optionLabels.length,
          0,
        ),
      0,
    );
    const plannedBubbleCount = layoutPlan.sessions.reduce((sum, session) => {
      return (
        sum +
        session.runs.reduce((runSum, run) => {
          return (
            runSum +
            run.bands.reduce(
              (bandSum, band) =>
                bandSum + band.questionCount * run.optionLabels.length,
              0,
            )
          );
        }, 0)
      );
    }, 0);

    expect(layoutPlan.sessions).toHaveLength(2);
    expect(layoutPlan.fitsSafely).toBe(true);
    expect(layoutPlan.effectiveBubbleRadius).toBeGreaterThanOrEqual(2.35);
    expect(plannedBubbleCount).toBe(expectedBubbleCount);
  });

  it('renders filled vertical simulacro sheets without losing marks in supplemental options', async () => {
    const blankPdfBytes = await buildExamSheetsPdf({
      exam: createSimulacroExam({
        templateType: ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
      }),
      sheets: [createSheet(1)],
    });
    const filledPdfBytes = await buildExamSheetsPdf({
      exam: createSimulacroExam({
        templateType: ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
      }),
      sheets: [
        createSheet(1, {
          1: [AnswerOption.B],
          26: [AnswerOption.D],
          76: [AnswerOption.G],
          84: [AnswerOption.H],
          130: [AnswerOption.A],
          151: [AnswerOption.C],
          205: [AnswerOption.B],
          223: [AnswerOption.B],
        }),
      ],
    });

    const pdf = await PDFDocument.load(filledPdfBytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(filledPdfBytes.length).toBeGreaterThan(blankPdfBytes.length);
  });

  it('uses a compact barcode token and shortens it further for the vertical simulacro sheet', () => {
    expect(buildExamSheetBarcodeValue('ckzv0abc12345678')).toBe('SC35262C0');
    expect(
      buildExamSheetBarcodeValue(
        'ckzv0abc12345678',
        ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
      ),
    ).toBe('SC35262C');
  });

  it('uses QR only when explicitly requested for the vertical simulacro template', () => {
    expect(
      resolveSheetIdentifierFormat(
        'qr',
        ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
      ),
    ).toBe('qr');
    expect(
      resolveSheetIdentifierFormat('qr', ExamTemplateType.SIMULACRO_ICFES_V1),
    ).toBe('code39');
    expect(resolveSheetIdentifierFormat('barcode')).toBe('code39');
  });

  it('keeps the QR identifier layout inside the identifier field bounds', () => {
    const layout = resolveQrFieldLayout({
      x: 36,
      y: 684,
      width: PageSizes.A4[0] - 72,
      height: 46,
      barcodeInsetBottom: 6,
      barcodeInsetTop: 10,
    });

    expect(layout.qrX).toBeGreaterThanOrEqual(36);
    expect(layout.qrY).toBeGreaterThanOrEqual(684);
    expect(layout.qrX + layout.qrSize).toBeLessThanOrEqual(
      PageSizes.A4[0] - 36,
    );
    expect(layout.qrY + layout.qrSize).toBeLessThanOrEqual(684 + 46);
    expect(layout.valueX).toBeGreaterThan(layout.qrX + layout.qrSize);
    expect(layout.valueX + layout.valueMaxWidth).toBeLessThanOrEqual(
      PageSizes.A4[0] - 36,
    );
  });

  it('renders a distinct vertical simulacro PDF when QR identifiers are requested', async () => {
    const exam = createSimulacroExam({
      templateType: ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
    });
    const barcodePdfBytes = await buildExamSheetsPdf({
      exam,
      sheets: [createSheet(1)],
      sheetIdentifierFormat: 'barcode',
    });
    const qrPdfBytes = await buildExamSheetsPdf({
      exam,
      sheets: [createSheet(1)],
      sheetIdentifierFormat: 'qr',
    });

    await expect(PDFDocument.load(qrPdfBytes)).resolves.toBeDefined();
    expect(Buffer.from(qrPdfBytes).equals(Buffer.from(barcodePdfBytes))).toBe(
      false,
    );
  });

  it('keeps the standard single-sheet layout for non-20-question exams', async () => {
    const pdfBytes = await buildExamSheetsPdf({
      exam: {
        id: 'exam-30',
        title: 'Examen estandar',
        totalQuestions: 30,
        optionsCount: 4,
      },
      sheets: createSheets(3),
    });

    const pdf = await PDFDocument.load(pdfBytes);
    const firstPage = pdf.getPage(0);
    const { width, height } = firstPage.getSize();

    expect(pdf.getPageCount()).toBe(3);
    expect(width).toBe(PageSizes.A4[0]);
    expect(height).toBe(PageSizes.A4[1]);
  });
});

function createSheets(count: number): RenderableExamSheetItem[] {
  return Array.from({ length: count }, (_, index) => createSheet(index + 1));
}

function createSimulacroExam(
  overrides: Partial<{
    templateType: ExamTemplateType;
  }> = {},
) {
  return {
    id: 'simulacro-1',
    title: 'Simulacro ICFES Demo',
    type: ExamType.SIMULACRO_ICFES,
    templateType: overrides.templateType ?? ExamTemplateType.SIMULACRO_ICFES_V1,
    totalQuestions: 223,
    optionsCount: 8,
    sessionConfig: {
      version: 1 as const,
      totalQuestions: 223,
      maxOptionsCount: 8,
      sessions: [
        {
          sessionNumber: 1,
          name: 'Primera sesion',
          questionCount: 130,
          questionStart: 1,
          questionEnd: 130,
          displayQuestionStart: 1,
          displayQuestionEnd: 130,
          sections: [
            createSection(
              1,
              1,
              'SOCIALES_CIUDADANAS',
              'Sociales y ciudadanas',
              25,
              4,
              1,
            ),
            createSection(1, 2, 'MATEMATICAS', 'Matematicas', 25, 4, 26),
            createSection(
              1,
              3,
              'CIENCIAS_NATURALES',
              'Ciencias naturales',
              25,
              4,
              51,
            ),
            createSection(1, 4, 'INGLES', 'Ingles', 55, 8, 76),
          ],
        },
        {
          sessionNumber: 2,
          name: 'Segunda sesion',
          questionCount: 93,
          questionStart: 131,
          questionEnd: 223,
          displayQuestionStart: 1,
          displayQuestionEnd: 93,
          sections: [
            createSection(2, 1, 'MATEMATICAS', 'Matematicas', 20, 4, 1, 131),
            createSection(
              2,
              2,
              'LECTURA_CRITICA',
              'Lectura critica',
              35,
              4,
              21,
              151,
            ),
            createSection(
              2,
              3,
              'SOCIALES_CIUDADANAS',
              'Sociales y ciudadanas',
              19,
              4,
              56,
              186,
            ),
            createSection(
              2,
              4,
              'CIENCIAS_NATURALES',
              'Ciencias naturales',
              19,
              4,
              75,
              205,
            ),
          ],
        },
      ],
      subjects: [
        {
          subjectCode: 'CIENCIAS_NATURALES',
          name: 'Ciencias naturales',
          totalQuestions: 44,
          sessionNumbers: [1, 2],
          maxOptionsCount: 4,
        },
        {
          subjectCode: 'INGLES',
          name: 'Ingles',
          totalQuestions: 55,
          sessionNumbers: [1],
          maxOptionsCount: 8,
        },
        {
          subjectCode: 'LECTURA_CRITICA',
          name: 'Lectura critica',
          totalQuestions: 35,
          sessionNumbers: [2],
          maxOptionsCount: 4,
        },
        {
          subjectCode: 'MATEMATICAS',
          name: 'Matematicas',
          totalQuestions: 45,
          sessionNumbers: [1, 2],
          maxOptionsCount: 4,
        },
        {
          subjectCode: 'SOCIALES_CIUDADANAS',
          name: 'Sociales y ciudadanas',
          totalQuestions: 44,
          sessionNumbers: [1, 2],
          maxOptionsCount: 4,
        },
      ],
    },
  };
}

function createSheet(
  index: number,
  markedAnswers?: Partial<Record<number, AnswerOption[]>>,
): RenderableExamSheetItem {
  return {
    id: `sheet-${index}`,
    examId: 'exam',
    studentId: `student-${index}`,
    uniquePrintCode: `UPC-${index}`,
    status: ExamSheetStatus.GENERATED,
    pdfUrl: null,
    student: {
      id: `student-${index}`,
      studentCode: `ST-${String(index).padStart(2, '0')}`,
      firstName: `Student ${index}`,
      lastName: 'Test',
    },
    createdAt: new Date('2026-03-11T00:00:00.000Z').toISOString(),
    updatedAt: new Date('2026-03-11T00:00:00.000Z').toISOString(),
    markedAnswers,
  };
}

function createSection(
  sessionNumber: number,
  sectionIndex: number,
  subjectCode: string,
  name: string,
  questionCount: number,
  optionsCount: number,
  displayQuestionStart: number,
  questionStart?: number,
) {
  const resolvedQuestionStart =
    questionStart ??
    (sessionNumber === 1 ? displayQuestionStart : 130 + displayQuestionStart);

  return {
    sectionCode: `S${sessionNumber}_SEC_${String(sectionIndex).padStart(2, '0')}`,
    subjectCode,
    name,
    questionCount,
    questionStart: resolvedQuestionStart,
    questionEnd: resolvedQuestionStart + questionCount - 1,
    displayQuestionStart,
    displayQuestionEnd: displayQuestionStart + questionCount - 1,
    optionLabels: [
      AnswerOption.A,
      AnswerOption.B,
      AnswerOption.C,
      AnswerOption.D,
      AnswerOption.E,
      AnswerOption.F,
      AnswerOption.G,
      AnswerOption.H,
    ].slice(0, optionsCount),
    optionsCount,
  };
}

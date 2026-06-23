import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  AnswerOption,
  ExamSheetStatus,
  ExamStatus,
  Prisma,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import {
  buildExamSheetBarcodeValue,
  buildExamSheetsPdf,
  type RenderableExamSheetItem,
} from '../src/exams/exam-sheets-pdf.builder';

interface CliOptions {
  tag: string | null;
  outputDir: string | null;
  userEmail: string | null;
  questionCount: number;
  optionsCount: number;
  questionCountProvided: boolean;
  optionsCountProvided: boolean;
  reuseTag: boolean;
  replaceTag: boolean;
  deleteTag: boolean;
  resetTag: boolean;
}

interface ActorContext {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
}

interface StudentBlueprint {
  firstName: string;
  lastName: string;
  scenario: string;
}

interface ExamAnswerKeyEntry {
  questionNumber: number;
  correctOption: AnswerOption;
  scoreWeight: number;
}

interface StudentAnswerPlan {
  scenario: string;
  markedAnswers: Partial<Record<number, AnswerOption[]>>;
}

interface ExpectedQuestionResult {
  questionNumber: number;
  correctOption: AnswerOption;
  selectedOptions: AnswerOption[];
  state: 'filled' | 'blank' | 'multiple';
  isCorrect: boolean | null;
}

interface ExpectedStudentResult {
  studentCode: string;
  studentName: string;
  scenario: string;
  examSheetId: string;
  uniquePrintCode: string;
  barcodeValue: string;
  answersCompact: string;
  summary: {
    score: number;
    maxScore: number;
    percentage: number;
    correctCount: number;
    incorrectCount: number;
    blankCount: number;
    multipleCount: number;
    detectedCount: number;
    requiresManualReview: boolean;
  };
  answers: ExpectedQuestionResult[];
}

interface CaseData {
  course: {
    id: string;
    name: string;
    code: string;
  };
  exam: {
    id: string;
    title: string;
    questionCount: number;
    optionCount: number;
    status: ExamStatus;
  } | null;
  sheets: Array<{
    id: string;
    examId: string;
    studentId: string;
    uniquePrintCode: string;
    status: ExamSheetStatus;
    pdfUrl: string | null;
    createdAt: Date;
    updatedAt: Date;
    student: {
      id: string;
      studentCode: string;
      firstName: string;
      lastName: string | null;
    };
  }>;
}

const DEFAULT_QUESTION_COUNT = 20;
const DEFAULT_OPTIONS_COUNT = 4;
const DEFAULT_STUDENT_BLUEPRINTS: StudentBlueprint[] = [
  { firstName: 'Ana', lastName: 'Lopez', scenario: 'Clave exacta' },
  { firstName: 'Bruno', lastName: 'Garcia', scenario: 'Todas corridas +1' },
  { firstName: 'Camila', lastName: 'Torres', scenario: 'Todas corridas +2' },
  { firstName: 'Diego', lastName: 'Ruiz', scenario: 'Impares bien, pares mal' },
  { firstName: 'Elena', lastName: 'Castro', scenario: 'Primera mitad bien' },
  {
    firstName: 'Fabian',
    lastName: 'Mora',
    scenario: 'Dos preguntas en blanco',
  },
  {
    firstName: 'Gabriela',
    lastName: 'Rios',
    scenario: 'Dos preguntas multiples',
  },
  { firstName: 'Hector', lastName: 'Vega', scenario: 'Primas incorrectas' },
  { firstName: 'Ines', lastName: 'Diaz', scenario: 'Todo opcion A' },
  { firstName: 'Javier', lastName: 'Pardo', scenario: 'Todo ultima opcion' },
  {
    firstName: 'Karen',
    lastName: 'Soto',
    scenario: 'Mixto con blancos y errores',
  },
  { firstName: 'Luis', lastName: 'Quintero', scenario: 'Mixto con multiples' },
];

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));

  if (process.argv.slice(2).includes('--help')) {
    printHelp();
    return;
  }

  await loadEnvFile(resolve(process.cwd(), '.env'));

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL no esta disponible. Revisa apps/back/.env o exporta la variable en tu shell.',
    );
  }

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
  });

  try {
    const actor = await resolveActor(prisma, options.userEmail);
    const caseTag = buildCaseTag(options.tag);
    const courseCode = buildCourseCode(caseTag);
    const courseName = `Caso OMR ${caseTag}`;
    const examTitle = `Examen OMR ${caseTag}`;
    const outputDir = resolve(
      process.cwd(),
      options.outputDir ?? `generated/omr-test-cases/${caseTag}`,
    );
    const existingCase = await findExistingCase(
      prisma,
      actor.organizationId,
      courseCode,
      examTitle,
    );

    if (options.deleteTag) {
      const deleted = await deleteCaseByTag(
        prisma,
        actor.organizationId,
        courseCode,
      );
      await rm(outputDir, { recursive: true, force: true });

      console.log('');
      if (!deleted.found) {
        console.log(`[evalio] No existe un caso con el tag ${caseTag}.`);
      } else {
        console.log(`[evalio] Caso ${caseTag} eliminado.`);
        console.log(
          `[evalio] Curso eliminado: ${deleted.courseCode} | examenes ${deleted.examsDeleted} | estudiantes ${deleted.studentsDeleted}`,
        );
        console.log(`[evalio] Directorio eliminado: ${outputDir}`);
      }
      console.log('');
      return;
    }

    if (options.resetTag) {
      const reset = await resetCaseByTag(
        prisma,
        actor.organizationId,
        courseCode,
      );

      console.log('');
      if (!reset.found) {
        console.log(`[evalio] No existe un caso con el tag ${caseTag}.`);
      } else {
        console.log(`[evalio] Caso ${caseTag} reiniciado.`);
        console.log(
          `[evalio] Examenes conservados: ${reset.examsKept} | hojas reiniciadas: ${reset.sheetsReset} | scans eliminados: ${reset.scansDeleted} | respuestas eliminadas: ${reset.scanAnswersDeleted} | calificaciones eliminadas: ${reset.gradesDeleted} | acciones eliminadas: ${reset.reviewActionsDeleted}`,
        );
        console.log(
          `[evalio] Archivos preservados: ${outputDir} (puedes reutilizar los PDFs ya impresos).`,
        );
      }
      console.log('');
      return;
    }

    if (existingCase && !options.reuseTag && !options.replaceTag) {
      throw new Error(
        `Ya existe un caso con el tag ${caseTag}. Usa --reuse-tag para reutilizarlo, --replace-tag para recrearlo, --reset-tag para reiniciar resultados o --delete-tag para borrarlo.`,
      );
    }

    if (existingCase && options.replaceTag) {
      await deleteCaseByTag(prisma, actor.organizationId, courseCode);
      await rm(outputDir, { recursive: true, force: true });
    }

    const effectiveQuestionCount =
      existingCase?.exam?.questionCount ?? options.questionCount;
    const effectiveOptionsCount =
      existingCase?.exam?.optionCount ?? options.optionsCount;

    if (
      existingCase?.exam &&
      options.questionCountProvided &&
      existingCase.exam.questionCount !== options.questionCount
    ) {
      throw new Error(
        `El caso ${caseTag} ya existe con ${existingCase.exam.questionCount} preguntas. Usa --replace-tag si quieres recrearlo con otra configuracion.`,
      );
    }

    if (
      existingCase?.exam &&
      options.optionsCountProvided &&
      existingCase.exam.optionCount !== options.optionsCount
    ) {
      throw new Error(
        `El caso ${caseTag} ya existe con ${existingCase.exam.optionCount} opciones. Usa --replace-tag si quieres recrearlo con otra configuracion.`,
      );
    }

    const answerKey = buildAnswerKey(
      effectiveQuestionCount,
      effectiveOptionsCount,
    );
    const studentPlans = buildStudentPlans(answerKey, effectiveOptionsCount);
    const scoreByQuestion = answerKey.reduce(
      (sum, entry) => sum + entry.scoreWeight,
      0,
    );

    await rm(outputDir, { recursive: true, force: true });
    await mkdir(outputDir, { recursive: true });

    const caseData = options.reuseTag
      ? await reuseExistingCase(prisma, {
          actor,
          existingCase,
          courseCode,
          courseName,
          examTitle,
          questionCount: effectiveQuestionCount,
          optionsCount: effectiveOptionsCount,
          answerKey,
        })
      : await createFreshCase(prisma, {
          actor,
          courseCode,
          courseName,
          examTitle,
          questionCount: effectiveQuestionCount,
          optionsCount: effectiveOptionsCount,
          answerKey,
        });

    if (!caseData.exam) {
      throw new Error(`No fue posible resolver el examen del caso ${caseTag}.`);
    }

    const renderableSheets: RenderableExamSheetItem[] = caseData.sheets.map(
      (sheet, index) => ({
        id: sheet.id,
        examId: sheet.examId,
        studentId: sheet.studentId,
        uniquePrintCode: sheet.uniquePrintCode,
        status: sheet.status,
        pdfUrl: sheet.pdfUrl,
        student: {
          id: sheet.student.id,
          studentCode: sheet.student.studentCode,
          firstName: sheet.student.firstName,
          lastName: sheet.student.lastName,
        },
        createdAt: sheet.createdAt.toISOString(),
        updatedAt: sheet.updatedAt.toISOString(),
        markedAnswers: studentPlans[index]?.markedAnswers ?? {},
      }),
    );

    const blankSheets: RenderableExamSheetItem[] = renderableSheets.map(
      (sheet) => ({
        ...sheet,
        markedAnswers: undefined,
      }),
    );

    const expectedStudents = renderableSheets.map((sheet, index) =>
      buildExpectedStudentResult(sheet, studentPlans[index], answerKey),
    );

    const filledPdfBytes = await buildExamSheetsPdf({
      exam: {
        id: caseData.exam.id,
        title: caseData.exam.title,
        totalQuestions: caseData.exam.questionCount,
        optionsCount: caseData.exam.optionCount,
      },
      sheets: renderableSheets,
      layout: 'auto',
    });

    const blankPdfBytes = await buildExamSheetsPdf({
      exam: {
        id: caseData.exam.id,
        title: caseData.exam.title,
        totalQuestions: caseData.exam.questionCount,
        optionsCount: caseData.exam.optionCount,
      },
      sheets: blankSheets,
      layout: 'auto',
    });

    const files = {
      filledPdf: 'filled-answer-sheets.pdf',
      blankPdf: 'blank-answer-sheets.pdf',
      expectedCsv: 'expected-results.csv',
      manifest: 'manifest.json',
      summary: 'README.txt',
    };

    const manifest = {
      generatedAt: new Date().toISOString(),
      tag: caseTag,
      actor,
      organization: {
        id: actor.organizationId,
        name: actor.organizationName,
        slug: actor.organizationSlug,
      },
      course: {
        id: caseData.course.id,
        name: caseData.course.name,
        code: caseData.course.code,
      },
      exam: {
        id: caseData.exam.id,
        title: caseData.exam.title,
        questionCount: caseData.exam.questionCount,
        optionsCount: caseData.exam.optionCount,
        status: caseData.exam.status,
      },
      answerKey: answerKey.map((entry) => ({
        questionNumber: entry.questionNumber,
        correctOption: entry.correctOption,
        scoreWeight: entry.scoreWeight,
      })),
      files,
      students: expectedStudents,
      totals: {
        students: expectedStudents.length,
        maxScorePerStudent: scoreByQuestion,
      },
    };

    await Promise.all([
      writeFile(
        resolve(outputDir, files.filledPdf),
        Buffer.from(filledPdfBytes),
      ),
      writeFile(resolve(outputDir, files.blankPdf), Buffer.from(blankPdfBytes)),
      writeFile(
        resolve(outputDir, files.expectedCsv),
        buildExpectedResultsCsv(expectedStudents),
      ),
      writeFile(
        resolve(outputDir, files.manifest),
        `${JSON.stringify(manifest, null, 2)}\n`,
      ),
      writeFile(
        resolve(outputDir, files.summary),
        buildSummaryFile({
          outputDir,
          actor,
          courseId: caseData.course.id,
          courseName: caseData.course.name,
          courseCode: caseData.course.code,
          examId: caseData.exam.id,
          examTitle: caseData.exam.title,
          questionCount: caseData.exam.questionCount,
          optionsCount: caseData.exam.optionCount,
          files,
        }),
      ),
    ]);

    console.log('');
    console.log('[evalio] Caso OMR generado.');
    console.log(
      `[evalio] Organizacion: ${actor.organizationName} (${actor.organizationSlug})`,
    );
    console.log(`[evalio] Usuario: ${actor.email}`);
    console.log(
      `[evalio] Curso: ${caseData.course.name} | codigo ${caseData.course.code} | id ${caseData.course.id}`,
    );
    console.log(
      `[evalio] Examen: ${caseData.exam.title} | id ${caseData.exam.id}`,
    );
    console.log(`[evalio] Salida: ${outputDir}`);
    console.log(`[evalio] PDF lleno: ${resolve(outputDir, files.filledPdf)}`);
    console.log(
      `[evalio] PDF en blanco: ${resolve(outputDir, files.blankPdf)}`,
    );
    console.log(
      `[evalio] Esperados CSV: ${resolve(outputDir, files.expectedCsv)}`,
    );
    console.log(`[evalio] Manifest: ${resolve(outputDir, files.manifest)}`);
    console.log('');
  } finally {
    await prisma.$disconnect();
  }
}

function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    tag: null,
    outputDir: null,
    userEmail: null,
    questionCount: DEFAULT_QUESTION_COUNT,
    optionsCount: DEFAULT_OPTIONS_COUNT,
    questionCountProvided: false,
    optionsCountProvided: false,
    reuseTag: false,
    replaceTag: false,
    deleteTag: false,
    resetTag: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    const nextValue = argv[index + 1];

    if (token === '--') {
      continue;
    }

    if (token === '--help') {
      continue;
    }

    if (token === '--reuse-tag') {
      options.reuseTag = true;
      continue;
    }

    if (token === '--replace-tag') {
      options.replaceTag = true;
      continue;
    }

    if (token === '--delete-tag') {
      options.deleteTag = true;
      continue;
    }

    if (token === '--reset-tag') {
      options.resetTag = true;
      continue;
    }

    if (token === '--tag') {
      options.tag = requireNextValue(token, nextValue);
      index += 1;
      continue;
    }

    if (token === '--output-dir') {
      options.outputDir = requireNextValue(token, nextValue);
      index += 1;
      continue;
    }

    if (token === '--user-email') {
      options.userEmail = requireNextValue(token, nextValue);
      index += 1;
      continue;
    }

    if (token === '--question-count') {
      options.questionCount = parseIntegerArg(
        token,
        requireNextValue(token, nextValue),
      );
      options.questionCountProvided = true;
      index += 1;
      continue;
    }

    if (token === '--options-count') {
      options.optionsCount = parseIntegerArg(
        token,
        requireNextValue(token, nextValue),
      );
      options.optionsCountProvided = true;
      index += 1;
      continue;
    }

    throw new Error(`Argumento no reconocido: ${token}`);
  }

  if (![20, 30, 50].includes(options.questionCount)) {
    throw new Error('--question-count solo admite 20, 30 o 50.');
  }

  if (![4, 5].includes(options.optionsCount)) {
    throw new Error('--options-count solo admite 4 o 5.');
  }

  const selectedModes = [
    options.reuseTag,
    options.replaceTag,
    options.deleteTag,
    options.resetTag,
  ].filter(Boolean).length;

  if (selectedModes > 1) {
    throw new Error(
      'Solo puedes usar una operacion entre --reuse-tag, --replace-tag, --delete-tag o --reset-tag.',
    );
  }

  if (
    (options.reuseTag ||
      options.replaceTag ||
      options.deleteTag ||
      options.resetTag) &&
    !options.tag
  ) {
    throw new Error(
      'Debes indicar --tag cuando uses --reuse-tag, --replace-tag, --delete-tag o --reset-tag.',
    );
  }

  return options;
}

function printHelp(): void {
  console.log(
    `
Uso:
  pnpm --dir apps/back run omr:test-case -- [opciones]

Opciones:
  --tag <valor>           Etiqueta corta para el caso. Si no se envia, usa timestamp.
  --user-email <correo>   Fuerza el usuario/organizacion sobre la que se creara el caso.
  --output-dir <ruta>     Directorio de salida relativo a apps/back.
  --question-count <n>    20, 30 o 50. Default: 20.
  --options-count <n>     4 o 5. Default: 4.
  --reuse-tag             Reutiliza el curso/examen/estudiantes del tag y solo regenera artefactos.
  --replace-tag           Elimina el caso del tag y lo crea de nuevo.
  --delete-tag            Elimina datos y archivos generados del tag.
  --reset-tag             Reinicia resultados del tag y conserva curso/examen/estudiantes/hojas.
  --help                  Muestra esta ayuda.

Ejemplo:
  pnpm --dir apps/back run omr:test-case -- --tag demo-marzo --reuse-tag
`.trim(),
  );
}

function requireNextValue(flag: string, value: string | undefined): string {
  if (!value || value.startsWith('--')) {
    throw new Error(`Falta el valor para ${flag}.`);
  }

  return value;
}

function parseIntegerArg(flag: string, value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new Error(`${flag} debe ser un entero.`);
  }

  return parsed;
}

async function loadEnvFile(filePath: string): Promise<void> {
  if (process.env.DATABASE_URL?.trim()) {
    return;
  }

  try {
    const content = await readFile(filePath, 'utf8');

    for (const rawLine of content.split(/\r?\n/u)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) {
        continue;
      }

      const separatorIndex = line.indexOf('=');
      if (separatorIndex <= 0) {
        continue;
      }

      const key = line.slice(0, separatorIndex).trim();
      const value = stripWrappingQuotes(line.slice(separatorIndex + 1).trim());

      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    return;
  }
}

function stripWrappingQuotes(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

async function resolveActor(
  prisma: PrismaClient,
  userEmail: string | null,
): Promise<ActorContext> {
  const user = userEmail
    ? await prisma.user.findFirst({
        where: {
          email: userEmail.trim(),
          isActive: true,
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      })
    : await prisma.user.findFirst({
        where: {
          isActive: true,
          role: {
            in: [UserRole.OWNER, UserRole.ADMIN, UserRole.TEACHER],
          },
        },
        orderBy: [{ createdAt: 'asc' }],
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      });

  if (!user) {
    throw new Error(
      userEmail
        ? `No existe un usuario activo con email ${userEmail}.`
        : 'No hay usuarios activos tipo OWNER/ADMIN/TEACHER. Crea uno primero, por ejemplo con pnpm --dir apps/back run seed:temp-user.',
    );
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    organizationId: user.organization.id,
    organizationName: user.organization.name,
    organizationSlug: user.organization.slug,
  };
}

async function findExistingCase(
  prisma: PrismaClient,
  organizationId: string,
  courseCode: string,
  expectedExamTitle: string,
): Promise<CaseData | null> {
  const course = await prisma.course.findFirst({
    where: {
      organizationId,
      code: courseCode,
    },
    select: {
      id: true,
      name: true,
      code: true,
    },
  });

  if (!course) {
    return null;
  }

  const exams = await prisma.exam.findMany({
    where: {
      organizationId,
      courseId: course.id,
    },
    orderBy: [{ createdAt: 'asc' }],
    select: {
      id: true,
      title: true,
      questionCount: true,
      optionCount: true,
      status: true,
    },
  });

  const exam =
    exams.find((candidate) => candidate.title === expectedExamTitle) ??
    exams[0] ??
    null;

  if (!exam) {
    return {
      course,
      exam: null,
      sheets: [],
    };
  }

  const studentCodes = DEFAULT_STUDENT_BLUEPRINTS.map((_blueprint, index) =>
    buildStudentCode(courseCode, index),
  );
  const students = await prisma.student.findMany({
    where: {
      organizationId,
      studentCode: {
        in: studentCodes,
      },
    },
    orderBy: [{ studentCode: 'asc' }],
    select: {
      id: true,
      studentCode: true,
      firstName: true,
      lastName: true,
    },
  });

  const sheets = await prisma.examSheet.findMany({
    where: {
      examId: exam.id,
      studentId: {
        in: students.map((student) => student.id),
      },
    },
    include: {
      student: {
        select: {
          id: true,
          studentCode: true,
          firstName: true,
          lastName: true,
        },
      },
    },
    orderBy: [
      {
        student: {
          studentCode: 'asc',
        },
      },
    ],
  });

  return {
    course,
    exam,
    sheets,
  };
}

async function createFreshCase(
  prisma: PrismaClient,
  input: {
    actor: ActorContext;
    courseCode: string;
    courseName: string;
    examTitle: string;
    questionCount: number;
    optionsCount: number;
    answerKey: ExamAnswerKeyEntry[];
  },
): Promise<CaseData> {
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.create({
      data: {
        organizationId: input.actor.organizationId,
        name: input.courseName,
        code: input.courseCode,
      },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    const students = [];
    for (const [index, blueprint] of DEFAULT_STUDENT_BLUEPRINTS.entries()) {
      const student = await tx.student.create({
        data: {
          organizationId: input.actor.organizationId,
          courseId: course.id,
          studentCode: buildStudentCode(input.courseCode, index),
          firstName: blueprint.firstName,
          lastName: blueprint.lastName,
        },
      });
      students.push(student);
    }

    const exam = await tx.exam.create({
      data: {
        organizationId: input.actor.organizationId,
        courseId: course.id,
        createdByUserId: input.actor.id,
        title: input.examTitle,
        questionCount: input.questionCount,
        optionCount: input.optionsCount,
        status: ExamStatus.PUBLISHED,
        publishedAt: new Date(),
      },
      select: {
        id: true,
        title: true,
        questionCount: true,
        optionCount: true,
        status: true,
      },
    });

    await tx.examAnswerKey.create({
      data: {
        examId: exam.id,
        version: 1,
        answers: input.answerKey as unknown as Prisma.InputJsonValue,
      },
    });

    const sheets = [];
    for (const student of students) {
      const sheet = await tx.examSheet.create({
        data: {
          examId: exam.id,
          studentId: student.id,
          uniquePrintCode: buildUniquePrintCode(exam.id, student),
          status: ExamSheetStatus.GENERATED,
        },
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });
      sheets.push(sheet);
    }

    return {
      course,
      exam,
      sheets,
    };
  });
}

async function reuseExistingCase(
  prisma: PrismaClient,
  input: {
    actor: ActorContext;
    existingCase: CaseData | null;
    courseCode: string;
    courseName: string;
    examTitle: string;
    questionCount: number;
    optionsCount: number;
    answerKey: ExamAnswerKeyEntry[];
  },
): Promise<CaseData> {
  if (!input.existingCase) {
    return createFreshCase(prisma, input);
  }

  return prisma.$transaction(async (tx) => {
    const course = await tx.course.update({
      where: {
        id: input.existingCase!.course.id,
      },
      data: {
        name: input.courseName,
      },
      select: {
        id: true,
        name: true,
        code: true,
      },
    });

    const students = [];
    for (const [index, blueprint] of DEFAULT_STUDENT_BLUEPRINTS.entries()) {
      const studentCode = buildStudentCode(input.courseCode, index);
      const existingStudent = await tx.student.findFirst({
        where: {
          organizationId: input.actor.organizationId,
          studentCode,
        },
        select: {
          id: true,
        },
      });

      const student = existingStudent
        ? await tx.student.update({
            where: {
              id: existingStudent.id,
            },
            data: {
              courseId: course.id,
              firstName: blueprint.firstName,
              lastName: blueprint.lastName,
            },
          })
        : await tx.student.create({
            data: {
              organizationId: input.actor.organizationId,
              courseId: course.id,
              studentCode,
              firstName: blueprint.firstName,
              lastName: blueprint.lastName,
            },
          });

      students.push(student);
    }

    const exam = input.existingCase?.exam
      ? await tx.exam.update({
          where: {
            id: input.existingCase.exam.id,
          },
          data: {
            title: input.examTitle,
            status: ExamStatus.PUBLISHED,
            publishedAt: new Date(),
          },
          select: {
            id: true,
            title: true,
            questionCount: true,
            optionCount: true,
            status: true,
          },
        })
      : await tx.exam.create({
          data: {
            organizationId: input.actor.organizationId,
            courseId: course.id,
            createdByUserId: input.actor.id,
            title: input.examTitle,
            questionCount: input.questionCount,
            optionCount: input.optionsCount,
            status: ExamStatus.PUBLISHED,
            publishedAt: new Date(),
          },
          select: {
            id: true,
            title: true,
            questionCount: true,
            optionCount: true,
            status: true,
          },
        });

    await tx.examAnswerKey.upsert({
      where: {
        examId: exam.id,
      },
      update: {
        answers: input.answerKey as unknown as Prisma.InputJsonValue,
        version: {
          increment: 1,
        },
      },
      create: {
        examId: exam.id,
        version: 1,
        answers: input.answerKey as unknown as Prisma.InputJsonValue,
      },
    });

    for (const student of students) {
      await tx.examSheet.upsert({
        where: {
          examId_studentId: {
            examId: exam.id,
            studentId: student.id,
          },
        },
        update: {},
        create: {
          examId: exam.id,
          studentId: student.id,
          uniquePrintCode: buildUniquePrintCode(exam.id, student),
          status: ExamSheetStatus.GENERATED,
        },
      });
    }

    const sheets = await tx.examSheet.findMany({
      where: {
        examId: exam.id,
        studentId: {
          in: students.map((student) => student.id),
        },
      },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [
        {
          student: {
            studentCode: 'asc',
          },
        },
      ],
    });

    return {
      course,
      exam,
      sheets,
    };
  });
}

async function deleteCaseByTag(
  prisma: PrismaClient,
  organizationId: string,
  courseCode: string,
): Promise<{
  found: boolean;
  courseCode: string;
  examsDeleted: number;
  studentsDeleted: number;
}> {
  const course = await prisma.course.findFirst({
    where: {
      organizationId,
      code: courseCode,
    },
    select: {
      id: true,
      code: true,
    },
  });

  if (!course) {
    return {
      found: false,
      courseCode,
      examsDeleted: 0,
      studentsDeleted: 0,
    };
  }

  return prisma.$transaction(async (tx) => {
    const examsDeleted = await tx.exam.deleteMany({
      where: {
        organizationId,
        courseId: course.id,
      },
    });

    const studentsDeleted = await tx.student.deleteMany({
      where: {
        organizationId,
        OR: [
          {
            courseId: course.id,
          },
          {
            studentCode: {
              startsWith: `${courseCode}-`,
            },
          },
        ],
      },
    });

    await tx.course.delete({
      where: {
        id: course.id,
      },
    });

    return {
      found: true,
      courseCode: course.code,
      examsDeleted: examsDeleted.count,
      studentsDeleted: studentsDeleted.count,
    };
  });
}

async function resetCaseByTag(
  prisma: PrismaClient,
  organizationId: string,
  courseCode: string,
): Promise<{
  found: boolean;
  courseCode: string;
  examsKept: number;
  sheetsReset: number;
  scansDeleted: number;
  scanAnswersDeleted: number;
  gradesDeleted: number;
  reviewActionsDeleted: number;
}> {
  const course = await prisma.course.findFirst({
    where: {
      organizationId,
      code: courseCode,
    },
    select: {
      id: true,
      code: true,
    },
  });

  if (!course) {
    return {
      found: false,
      courseCode,
      examsKept: 0,
      sheetsReset: 0,
      scansDeleted: 0,
      scanAnswersDeleted: 0,
      gradesDeleted: 0,
      reviewActionsDeleted: 0,
    };
  }

  const exams = await prisma.exam.findMany({
    where: {
      organizationId,
      courseId: course.id,
    },
    select: {
      id: true,
    },
  });
  const examIds = exams.map((exam) => exam.id);

  const sheets = examIds.length
    ? await prisma.examSheet.findMany({
        where: {
          examId: {
            in: examIds,
          },
        },
        select: {
          id: true,
        },
      })
    : [];
  const sheetIds = sheets.map((sheet) => sheet.id);

  const scans = examIds.length
    ? await prisma.scan.findMany({
        where: {
          examId: {
            in: examIds,
          },
        },
        select: {
          id: true,
        },
      })
    : [];
  const scanIds = scans.map((scan) => scan.id);

  return prisma.$transaction(async (tx) => {
    const reviewActionsDeleted = sheetIds.length
      ? await tx.reviewAction.deleteMany({
          where: {
            examSheetId: {
              in: sheetIds,
            },
          },
        })
      : { count: 0 };

    const gradesDeleted = sheetIds.length
      ? await tx.grade.deleteMany({
          where: {
            examSheetId: {
              in: sheetIds,
            },
          },
        })
      : { count: 0 };

    const scanAnswersDeleted = scanIds.length
      ? await tx.scanAnswer.deleteMany({
          where: {
            scanId: {
              in: scanIds,
            },
          },
        })
      : { count: 0 };

    const scansDeleted = scanIds.length
      ? await tx.scan.deleteMany({
          where: {
            id: {
              in: scanIds,
            },
          },
        })
      : { count: 0 };

    const sheetsReset = sheetIds.length
      ? await tx.examSheet.updateMany({
          where: {
            id: {
              in: sheetIds,
            },
          },
          data: {
            status: ExamSheetStatus.GENERATED,
            pdfUrl: null,
            uploadedAt: null,
            processedAt: null,
          },
        })
      : { count: 0 };

    return {
      found: true,
      courseCode: course.code,
      examsKept: examIds.length,
      sheetsReset: sheetsReset.count,
      scansDeleted: scansDeleted.count,
      scanAnswersDeleted: scanAnswersDeleted.count,
      gradesDeleted: gradesDeleted.count,
      reviewActionsDeleted: reviewActionsDeleted.count,
    };
  });
}

function buildCaseTag(inputTag: string | null): string {
  if (inputTag?.trim()) {
    return slugify(inputTag);
  }

  const now = new Date();
  const compact = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/u, '')
    .replace('T', '-')
    .toLowerCase();
  return `case-${compact}`;
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  if (!slug) {
    throw new Error('El tag no puede quedar vacio despues de normalizarse.');
  }

  return slug;
}

function buildCourseCode(caseTag: string): string {
  return `OMR-${caseTag}`
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '-')
    .slice(0, 48);
}

function buildStudentCode(courseCode: string, index: number): string {
  return `${courseCode}-${String(index + 1).padStart(2, '0')}`;
}

function buildAnswerKey(
  questionCount: number,
  optionsCount: number,
): ExamAnswerKeyEntry[] {
  const allowedOptions = getAllowedOptions(optionsCount);

  return Array.from({ length: questionCount }, (_, index) => ({
    questionNumber: index + 1,
    correctOption: allowedOptions[(index * 3 + 1) % allowedOptions.length],
    scoreWeight: 1,
  }));
}

function buildStudentPlans(
  answerKey: ExamAnswerKeyEntry[],
  optionsCount: number,
): StudentAnswerPlan[] {
  const allowedOptions = getAllowedOptions(optionsCount);
  const questionCount = answerKey.length;
  const blankSlotA = pickQuestion(questionCount, 0.2);
  const blankSlotB = pickQuestion(questionCount, 0.62);
  const multipleSlotA = pickQuestion(questionCount, 0.15);
  const multipleSlotB = pickQuestion(questionCount, 0.8);

  return DEFAULT_STUDENT_BLUEPRINTS.map((blueprint, index) => {
    const markedAnswers: Partial<Record<number, AnswerOption[]>> = {};

    for (const entry of answerKey) {
      let selectedOptions: AnswerOption[];

      switch (index) {
        case 0:
          selectedOptions = [entry.correctOption];
          break;
        case 1:
          selectedOptions = [
            shiftOption(entry.correctOption, 1, allowedOptions),
          ];
          break;
        case 2:
          selectedOptions = [
            shiftOption(entry.correctOption, 2, allowedOptions),
          ];
          break;
        case 3:
          selectedOptions =
            entry.questionNumber % 2 === 1
              ? [entry.correctOption]
              : [shiftOption(entry.correctOption, 1, allowedOptions)];
          break;
        case 4:
          selectedOptions =
            entry.questionNumber <= Math.ceil(questionCount / 2)
              ? [entry.correctOption]
              : [shiftOption(entry.correctOption, 2, allowedOptions)];
          break;
        case 5:
          selectedOptions =
            entry.questionNumber === blankSlotA ||
            entry.questionNumber === blankSlotB
              ? []
              : [entry.correctOption];
          break;
        case 6:
          selectedOptions =
            entry.questionNumber === multipleSlotA ||
            entry.questionNumber === multipleSlotB
              ? [
                  entry.correctOption,
                  shiftOption(entry.correctOption, 1, allowedOptions),
                ]
              : [entry.correctOption];
          break;
        case 7:
          selectedOptions = isPrime(entry.questionNumber)
            ? [shiftOption(entry.correctOption, 1, allowedOptions)]
            : [entry.correctOption];
          break;
        case 8:
          selectedOptions = [allowedOptions[0]];
          break;
        case 9:
          selectedOptions = [allowedOptions[allowedOptions.length - 1]];
          break;
        case 10:
          selectedOptions =
            entry.questionNumber === blankSlotA
              ? []
              : entry.questionNumber % 3 === 0
                ? [shiftOption(entry.correctOption, 1, allowedOptions)]
                : [entry.correctOption];
          break;
        case 11:
          selectedOptions =
            entry.questionNumber === multipleSlotB
              ? [
                  shiftOption(entry.correctOption, 1, allowedOptions),
                  shiftOption(entry.correctOption, 2, allowedOptions),
                ]
              : entry.questionNumber === blankSlotB
                ? []
                : entry.questionNumber % 4 === 0
                  ? [shiftOption(entry.correctOption, 3, allowedOptions)]
                  : [entry.correctOption];
          break;
        default:
          selectedOptions = [entry.correctOption];
      }

      markedAnswers[entry.questionNumber] = selectedOptions;
    }

    return {
      scenario: blueprint.scenario,
      markedAnswers,
    };
  });
}

function pickQuestion(questionCount: number, ratio: number): number {
  return Math.min(
    questionCount,
    Math.max(1, Math.round(questionCount * ratio)),
  );
}

function shiftOption(
  option: AnswerOption,
  offset: number,
  allowedOptions: AnswerOption[],
): AnswerOption {
  const currentIndex = allowedOptions.indexOf(option);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  return allowedOptions[(safeIndex + offset) % allowedOptions.length];
}

function isPrime(value: number): boolean {
  if (value < 2) {
    return false;
  }

  for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
    if (value % divisor === 0) {
      return false;
    }
  }

  return true;
}

function getAllowedOptions(optionsCount: number): AnswerOption[] {
  return [
    AnswerOption.A,
    AnswerOption.B,
    AnswerOption.C,
    AnswerOption.D,
    AnswerOption.E,
  ].slice(0, optionsCount);
}

function buildUniquePrintCode(
  examId: string,
  student: { id: string; studentCode: string },
): string {
  return `EVL-${examId.toUpperCase()}-${student.studentCode.toUpperCase()}-${student.id.toUpperCase()}`;
}

function buildExpectedStudentResult(
  sheet: RenderableExamSheetItem,
  plan: StudentAnswerPlan | undefined,
  answerKey: ExamAnswerKeyEntry[],
): ExpectedStudentResult {
  const answers: ExpectedQuestionResult[] = answerKey.map((entry) => {
    const selectedOptions = plan?.markedAnswers[entry.questionNumber] ?? [];
    const state =
      selectedOptions.length === 0
        ? 'blank'
        : selectedOptions.length === 1
          ? 'filled'
          : 'multiple';
    const isCorrect =
      state === 'filled' ? selectedOptions[0] === entry.correctOption : null;

    return {
      questionNumber: entry.questionNumber,
      correctOption: entry.correctOption,
      selectedOptions,
      state,
      isCorrect,
    };
  });

  const summary = answers.reduce(
    (accumulator, answer) => {
      if (answer.state === 'filled') {
        accumulator.detectedCount += 1;
        if (answer.isCorrect) {
          accumulator.correctCount += 1;
          accumulator.score +=
            answerKey.find(
              (entry) => entry.questionNumber === answer.questionNumber,
            )?.scoreWeight ?? 0;
        } else {
          accumulator.incorrectCount += 1;
        }
      } else if (answer.state === 'blank') {
        accumulator.blankCount += 1;
      } else {
        accumulator.multipleCount += 1;
      }

      return accumulator;
    },
    {
      score: 0,
      maxScore: answerKey.reduce(
        (sum, entry) => sum + Number(entry.scoreWeight),
        0,
      ),
      percentage: 0,
      correctCount: 0,
      incorrectCount: 0,
      blankCount: 0,
      multipleCount: 0,
      detectedCount: 0,
      requiresManualReview: false,
    },
  );

  summary.percentage =
    summary.maxScore > 0
      ? Number(((summary.score / summary.maxScore) * 100).toFixed(2))
      : 0;
  summary.requiresManualReview = summary.multipleCount > 0;

  return {
    studentCode: sheet.student.studentCode,
    studentName: [sheet.student.firstName, sheet.student.lastName]
      .filter(Boolean)
      .join(' '),
    scenario: plan?.scenario ?? 'Sin escenario',
    examSheetId: sheet.id,
    uniquePrintCode: sheet.uniquePrintCode,
    barcodeValue: buildExamSheetBarcodeValue(sheet.id),
    answersCompact: answers
      .map((answer) => {
        const selected =
          answer.selectedOptions.length === 0
            ? '-'
            : answer.selectedOptions.join('+');
        return `${String(answer.questionNumber).padStart(2, '0')}:${selected}`;
      })
      .join(' '),
    summary,
    answers,
  };
}

function buildExpectedResultsCsv(
  expectedStudents: ExpectedStudentResult[],
): string {
  const header = [
    'studentCode',
    'studentName',
    'scenario',
    'examSheetId',
    'barcodeValue',
    'score',
    'maxScore',
    'percentage',
    'correctCount',
    'incorrectCount',
    'blankCount',
    'multipleCount',
    'requiresManualReview',
    'answers',
  ];

  const rows = expectedStudents.map((student) => [
    student.studentCode,
    student.studentName,
    student.scenario,
    student.examSheetId,
    student.barcodeValue,
    String(student.summary.score),
    String(student.summary.maxScore),
    student.summary.percentage.toFixed(2),
    String(student.summary.correctCount),
    String(student.summary.incorrectCount),
    String(student.summary.blankCount),
    String(student.summary.multipleCount),
    student.summary.requiresManualReview ? 'yes' : 'no',
    student.answersCompact,
  ]);

  return [header, ...rows]
    .map((row) => row.map(escapeCsvValue).join(','))
    .join('\n')
    .concat('\n');
}

function escapeCsvValue(value: string): string {
  if (/["\n,]/u.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }

  return value;
}

function buildSummaryFile(input: {
  outputDir: string;
  actor: ActorContext;
  courseId: string;
  courseName: string;
  courseCode: string;
  examId: string;
  examTitle: string;
  questionCount: number;
  optionsCount: number;
  files: {
    filledPdf: string;
    blankPdf: string;
    expectedCsv: string;
    manifest: string;
    summary: string;
  };
}): string {
  const layoutDescription =
    input.questionCount === 20
      ? 'Layout compacto Letter 4-up: 4 hojas por pagina.'
      : 'Layout estandar: una hoja por pagina.';

  return [
    'Evalio OMR test case',
    '',
    `Output: ${input.outputDir}`,
    `Organization: ${input.actor.organizationName} (${input.actor.organizationSlug})`,
    `User: ${input.actor.email}`,
    `Course: ${input.courseName} | code ${input.courseCode} | id ${input.courseId}`,
    `Exam: ${input.examTitle} | id ${input.examId}`,
    `Format: ${input.questionCount} preguntas / ${input.optionsCount} opciones`,
    `Sheets PDF: ${layoutDescription}`,
    '',
    'Files:',
    `- ${input.files.filledPdf}: hojas listas para imprimir`,
    `- ${input.files.blankPdf}: referencia en blanco del mismo examen`,
    `- ${input.files.expectedCsv}: resumen esperado por estudiante`,
    `- ${input.files.manifest}: detalle por pregunta`,
    '',
    'Recommended print settings:',
    '- Tamano del papel: Letter',
    '- Doble cara: desactivado',
    '- Copias por pagina: 1',
    '- Escala: 100% / tamano real',
    '- Solo usa "ajustar al area imprimible" si el driver aun recorta la pagina',
    '',
    'Suggested flow:',
    '1. Imprime filled-answer-sheets.pdf',
    '2. Escanea las hojas con el flujo mobile',
    '3. Compara los resultados del sistema contra expected-results.csv y manifest.json',
    '4. Si quieres repetir la prueba sin reimprimir, usa --reset-tag para limpiar resultados y empezar otra vez',
    '',
  ].join('\n');
}

void main().catch((error: unknown) => {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    console.error(
      '[evalio] Conflicto al crear el caso. Usa otro --tag para evitar codigos repetidos.',
    );
    process.exitCode = 1;
    return;
  }

  if (error instanceof Error) {
    console.error(`[evalio] ${error.message}`);
  } else {
    console.error('[evalio] Error inesperado al generar el caso OMR.');
    console.error(error);
  }

  process.exitCode = 1;
});

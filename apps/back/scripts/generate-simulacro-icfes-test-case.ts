import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  AnswerOption,
  ExamSheetStatus,
  ExamStatus,
  ExamTemplateType,
  ExamType,
  Prisma,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import {
  buildExamSheetBarcodeValue,
  buildExamSheetsPdf,
  type RenderableExamSheetItem,
} from '../src/exams/exam-sheets-pdf.builder';
import { buildExamAnswerKeyBreakdown } from '../src/exams/exam-answer-key-breakdown';
import {
  normalizeExamDefinition,
  type NormalizedExamDefinition,
} from '../src/exams/exam-configuration';
import type {
  ExamAnswerKeyBreakdown,
  ExamAnswerKeyEntryItem,
} from '../src/exams/exams.types';
import {
  SIMULACRO_ICFES_DEMO_STUDENTS,
  buildSimulacroIcfesDemoDefinition,
  type SimulacroDemoStudentBlueprint,
} from './fixtures/simulacro-icfes-demo.fixture';

interface CliOptions {
  tag: string | null;
  outputDir: string | null;
  userEmail: string | null;
  templateType: ExamTemplateType | null;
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

interface CaseData {
  course: {
    id: string;
    name: string;
    code: string;
  };
  exam: {
    id: string;
    title: string;
    type: ExamType;
    templateType: ExamTemplateType;
    questionCount: number;
    optionCount: number;
    sessionConfig: Prisma.JsonValue | null;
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

interface DemoQuestionProfile {
  questionNumber: number;
  sessionNumber: number;
  sessionName: string;
  sectionCode: string;
  sectionOrder: number;
  subjectCode: string;
  subjectName: string;
  displayQuestionNumber: number;
  questionIndexInSection: number;
  optionLabels: AnswerOption[];
  scoreWeight: number;
}

interface StudentAnswerPlan {
  scenario: string;
  markedAnswers: Partial<Record<number, AnswerOption[]>>;
}

interface ExpectedQuestionResult {
  questionNumber: number;
  sessionNumber: number;
  sessionName: string;
  sectionCode: string;
  subjectCode: string;
  subjectName: string;
  displayQuestionNumber: number;
  correctOption: AnswerOption;
  optionLabels: AnswerOption[];
  selectedOptions: AnswerOption[];
  state: 'filled' | 'blank' | 'multiple';
  isCorrect: boolean | null;
}

interface ResultSummary {
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  blankCount: number;
  multipleCount: number;
  detectedCount: number;
  requiresManualReview: boolean;
}

interface ExpectedSessionResult extends ResultSummary {
  sessionNumber: number;
  name: string;
}

interface ExpectedSubjectResult extends ResultSummary {
  subjectCode: string;
  name: string;
  sessionNumbers: number[];
  icfesComponentWeight: number | null;
  includedInEstimatedGlobal: boolean;
}

interface EstimatedGlobalResult {
  formula: string;
  ready: boolean;
  score100: number | null;
  score500: number | null;
  availableSubjectCodes: string[];
  missingSubjectCodes: string[];
}

interface ExpectedStudentResult {
  studentCode: string;
  studentName: string;
  scenario: string;
  examSheetId: string;
  uniquePrintCode: string;
  barcodeValue: string;
  summary: ResultSummary;
  sessions: ExpectedSessionResult[];
  subjects: ExpectedSubjectResult[];
  estimatedGlobal: EstimatedGlobalResult;
  answersCompact: string;
  answers: ExpectedQuestionResult[];
}

interface OutputFiles {
  filledPdf: string;
  blankPdf: string;
  expectedCsv: string;
  answerKeyJson: string;
  sessionConfigJson: string;
  manifest: string;
  summary: string;
}

const OUTPUT_FILES: OutputFiles = {
  filledPdf: 'filled-answer-sheets.pdf',
  blankPdf: 'blank-answer-sheets.pdf',
  expectedCsv: 'expected-results.csv',
  answerKeyJson: 'answer-key.json',
  sessionConfigJson: 'session-config.json',
  manifest: 'manifest.json',
  summary: 'README.txt',
};

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const options = parseCliArgs(argv);

  if (argv.includes('--help')) {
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
    const courseName = `Caso simulacro ${caseTag}`;
    const examTitle = `Simulacro ICFES ${caseTag}`;
    const outputDir = resolve(
      process.cwd(),
      options.outputDir ?? `generated/simulacro-icfes-test-cases/${caseTag}`,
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
        console.log(
          `[evalio] No existe un caso de simulacro con el tag ${caseTag}.`,
        );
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
        console.log(
          `[evalio] No existe un caso de simulacro con el tag ${caseTag}.`,
        );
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

    const requestedTemplateType =
      options.templateType ??
      (options.reuseTag && existingCase?.exam
        ? existingCase.exam.templateType
        : ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL);
    const examDefinition = buildSimulacroIcfesDemoDefinition(
      requestedTemplateType,
    );
    const questionProfiles = buildQuestionProfiles(examDefinition);
    const answerKey = buildAnswerKey(questionProfiles);
    const answerKeyBreakdown = buildExamAnswerKeyBreakdown(
      examDefinition,
      answerKey,
    );

    if (!answerKeyBreakdown) {
      throw new Error(
        'No se pudo construir el desglose de la clave para el simulacro demo.',
      );
    }

    if (existingCase?.exam && options.reuseTag) {
      ensureExistingCaseMatchesDemo(existingCase.exam, examDefinition);
    }

    if (existingCase && options.replaceTag) {
      await deleteCaseByTag(prisma, actor.organizationId, courseCode);
      await rm(outputDir, { recursive: true, force: true });
    }

    await rm(outputDir, { recursive: true, force: true });
    await mkdir(outputDir, { recursive: true });

    const caseData = options.reuseTag
      ? await reuseExistingCase(prisma, {
          actor,
          existingCase,
          courseCode,
          courseName,
          examTitle,
          examDefinition,
          answerKey,
        })
      : await createFreshCase(prisma, {
          actor,
          courseCode,
          courseName,
          examTitle,
          examDefinition,
          answerKey,
        });

    if (!caseData.exam) {
      throw new Error(`No fue posible resolver el examen del caso ${caseTag}.`);
    }
    const exam = caseData.exam;

    const studentPlans = buildStudentPlans(questionProfiles, answerKey);

    const renderableSheets: RenderableExamSheetItem[] = caseData.sheets.map(
      (sheet, index) => ({
        id: sheet.id,
        examId: sheet.examId,
        studentId: sheet.studentId,
        uniquePrintCode: sheet.uniquePrintCode,
        status: sheet.status,
        pdfUrl: sheet.pdfUrl,
        createdAt: sheet.createdAt.toISOString(),
        updatedAt: sheet.updatedAt.toISOString(),
        student: {
          id: sheet.student.id,
          studentCode: sheet.student.studentCode,
          firstName: sheet.student.firstName,
          lastName: sheet.student.lastName,
        },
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
      buildExpectedStudentResult({
        sheet,
        plan: studentPlans[index],
        questionProfiles,
        answerKey,
        answerKeyBreakdown,
        templateType: exam.templateType,
      }),
    );

    const filledPdfBytes = await buildExamSheetsPdf({
      exam: {
        id: exam.id,
        title: exam.title,
        totalQuestions: exam.questionCount,
        optionsCount: exam.optionCount,
        type: exam.type,
        templateType: exam.templateType,
        sessionConfig: examDefinition.sessionConfig,
      },
      sheets: renderableSheets,
      layout: 'auto',
    });

    const blankPdfBytes = await buildExamSheetsPdf({
      exam: {
        id: exam.id,
        title: exam.title,
        totalQuestions: exam.questionCount,
        optionsCount: exam.optionCount,
        type: exam.type,
        templateType: exam.templateType,
        sessionConfig: examDefinition.sessionConfig,
      },
      sheets: blankSheets,
      layout: 'auto',
    });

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
        type: caseData.exam.type,
        templateType: caseData.exam.templateType,
        questionCount: caseData.exam.questionCount,
        optionsCount: caseData.exam.optionCount,
        status: caseData.exam.status,
      },
      files: OUTPUT_FILES,
      sessionConfig: examDefinition.sessionConfig,
      answerKeyBreakdown,
      students: expectedStudents,
      totals: {
        students: expectedStudents.length,
        maxScorePerStudent: answerKey.reduce(
          (sum, entry) => sum + entry.scoreWeight,
          0,
        ),
      },
      validationTargets: {
        barcodeRecognition:
          '6/6 hojas reconocidas con impresion limpia y buena luz.',
        exactReadTarget:
          'La hoja de clave exacta debe quedar idealmente en 100%. Aceptacion practica: al menos 98% antes de correcciones manuales.',
        manualReviewSignals:
          'Las hojas con blancos o multiples deben activar revision manual o requerir correccion posterior.',
        englishSection:
          'La seccion de Ingles debe distinguir opciones A-H sin colapsar sistematicamente hacia las filas superiores.',
      },
    };

    await Promise.all([
      writeFile(
        resolve(outputDir, OUTPUT_FILES.filledPdf),
        Buffer.from(filledPdfBytes),
      ),
      writeFile(
        resolve(outputDir, OUTPUT_FILES.blankPdf),
        Buffer.from(blankPdfBytes),
      ),
      writeFile(
        resolve(outputDir, OUTPUT_FILES.expectedCsv),
        buildExpectedResultsCsv(expectedStudents, answerKeyBreakdown),
      ),
      writeFile(
        resolve(outputDir, OUTPUT_FILES.answerKeyJson),
        `${JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            examId: caseData.exam.id,
            answers: answerKey,
            breakdown: answerKeyBreakdown,
          },
          null,
          2,
        )}\n`,
      ),
      writeFile(
        resolve(outputDir, OUTPUT_FILES.sessionConfigJson),
        `${JSON.stringify(examDefinition.sessionConfig, null, 2)}\n`,
      ),
      writeFile(
        resolve(outputDir, OUTPUT_FILES.manifest),
        `${JSON.stringify(manifest, null, 2)}\n`,
      ),
      writeFile(
        resolve(outputDir, OUTPUT_FILES.summary),
        buildSummaryFile({
          outputDir,
          actor,
          courseId: caseData.course.id,
          courseName: caseData.course.name,
          courseCode: caseData.course.code,
          examId: caseData.exam.id,
          examTitle: caseData.exam.title,
          templateType: caseData.exam.templateType,
          questionCount: caseData.exam.questionCount,
          optionsCount: caseData.exam.optionCount,
          answerKeyBreakdown,
          files: OUTPUT_FILES,
        }),
      ),
    ]);

    console.log('');
    console.log('[evalio] Caso demo de Simulacro ICFES generado.');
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
    console.log(
      `[evalio] PDF lleno: ${resolve(outputDir, OUTPUT_FILES.filledPdf)}`,
    );
    console.log(
      `[evalio] PDF en blanco: ${resolve(outputDir, OUTPUT_FILES.blankPdf)}`,
    );
    console.log(
      `[evalio] Esperados CSV: ${resolve(outputDir, OUTPUT_FILES.expectedCsv)}`,
    );
    console.log(
      `[evalio] Clave: ${resolve(outputDir, OUTPUT_FILES.answerKeyJson)}`,
    );
    console.log(
      `[evalio] Session config: ${resolve(outputDir, OUTPUT_FILES.sessionConfigJson)}`,
    );
    console.log(
      `[evalio] Manifest: ${resolve(outputDir, OUTPUT_FILES.manifest)}`,
    );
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
    templateType: null,
    reuseTag: false,
    replaceTag: false,
    deleteTag: false,
    resetTag: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    const nextValue = argv[index + 1];

    if (token === '--' || token === '--help') {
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

    if (token === '--template-type') {
      const value = requireNextValue(token, nextValue).trim().toUpperCase();
      if (
        value !== ExamTemplateType.SIMULACRO_ICFES_V1 &&
        value !== ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL
      ) {
        throw new Error(
          '--template-type solo admite SIMULACRO_ICFES_V1 o SIMULACRO_ICFES_V2_VERTICAL.',
        );
      }
      options.templateType = value as ExamTemplateType;
      index += 1;
      continue;
    }

    throw new Error(`Argumento no reconocido: ${token}`);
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
  pnpm --dir apps/back run simulacro:test-case -- [opciones]

Opciones:
  --tag <valor>           Etiqueta corta para el caso. Si no se envia, usa timestamp.
  --user-email <correo>   Fuerza el usuario/organizacion sobre la que se creara el caso.
  --template-type <tipo>  Elige SIMULACRO_ICFES_V2_VERTICAL o SIMULACRO_ICFES_V1.
  --output-dir <ruta>     Directorio de salida relativo a apps/back.
  --reuse-tag             Reutiliza curso, examen y estudiantes del tag y solo regenera artefactos.
  --replace-tag           Elimina el caso del tag y lo crea de nuevo.
  --delete-tag            Elimina datos y archivos generados del tag.
  --reset-tag             Reinicia resultados del tag y conserva curso/examen/estudiantes/hojas.
  --help                  Muestra esta ayuda.

Ejemplos:
  pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes
  pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --template-type SIMULACRO_ICFES_V1
  pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --reuse-tag
`.trim(),
  );
}

function requireNextValue(flag: string, value: string | undefined): string {
  if (!value || value.startsWith('--')) {
    throw new Error(`Falta el valor para ${flag}.`);
  }

  return value;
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
      type: true,
      templateType: true,
      questionCount: true,
      optionCount: true,
      sessionConfig: true,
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

  const studentCodes = SIMULACRO_ICFES_DEMO_STUDENTS.map((_blueprint, index) =>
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

function ensureExistingCaseMatchesDemo(
  existingExam: NonNullable<CaseData['exam']>,
  expectedDefinition: NormalizedExamDefinition,
) {
  const normalized = normalizeExamDefinition({
    type: existingExam.type,
    templateType: existingExam.templateType,
    totalQuestions: existingExam.questionCount,
    optionsCount: existingExam.optionCount,
    sessionConfig: existingExam.sessionConfig,
  });

  const sameType = normalized.type === expectedDefinition.type;
  const sameTemplate =
    normalized.templateType === expectedDefinition.templateType;
  const sameQuestions =
    normalized.totalQuestions === expectedDefinition.totalQuestions;
  const sameOptions =
    normalized.optionsCount === expectedDefinition.optionsCount;
  const sameSessions =
    JSON.stringify(normalized.sessionConfig) ===
    JSON.stringify(expectedDefinition.sessionConfig);

  if (
    !sameType ||
    !sameTemplate ||
    !sameQuestions ||
    !sameOptions ||
    !sameSessions
  ) {
    throw new Error(
      'El tag ya existe, pero no coincide con la definicion del simulacro demo actual. Usa --replace-tag para recrearlo limpio.',
    );
  }
}

async function createFreshCase(
  prisma: PrismaClient,
  input: {
    actor: ActorContext;
    courseCode: string;
    courseName: string;
    examTitle: string;
    examDefinition: NormalizedExamDefinition;
    answerKey: ExamAnswerKeyEntryItem[];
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
    for (const [index, blueprint] of SIMULACRO_ICFES_DEMO_STUDENTS.entries()) {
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
        type: input.examDefinition.type,
        templateType: input.examDefinition.templateType,
        questionCount: input.examDefinition.totalQuestions,
        optionCount: input.examDefinition.optionsCount,
        sessionConfig: input.examDefinition
          .sessionConfig as unknown as Prisma.InputJsonValue,
        status: ExamStatus.PUBLISHED,
        publishedAt: new Date(),
      },
      select: {
        id: true,
        title: true,
        type: true,
        templateType: true,
        questionCount: true,
        optionCount: true,
        sessionConfig: true,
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
    examDefinition: NormalizedExamDefinition;
    answerKey: ExamAnswerKeyEntryItem[];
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
    for (const [index, blueprint] of SIMULACRO_ICFES_DEMO_STUDENTS.entries()) {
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
            type: input.examDefinition.type,
            templateType: input.examDefinition.templateType,
            questionCount: input.examDefinition.totalQuestions,
            optionCount: input.examDefinition.optionsCount,
            sessionConfig: input.examDefinition
              .sessionConfig as unknown as Prisma.InputJsonValue,
            status: ExamStatus.PUBLISHED,
            publishedAt: new Date(),
          },
          select: {
            id: true,
            title: true,
            type: true,
            templateType: true,
            questionCount: true,
            optionCount: true,
            sessionConfig: true,
            status: true,
          },
        })
      : await tx.exam.create({
          data: {
            organizationId: input.actor.organizationId,
            courseId: course.id,
            createdByUserId: input.actor.id,
            title: input.examTitle,
            type: input.examDefinition.type,
            templateType: input.examDefinition.templateType,
            questionCount: input.examDefinition.totalQuestions,
            optionCount: input.examDefinition.optionsCount,
            sessionConfig: input.examDefinition
              .sessionConfig as unknown as Prisma.InputJsonValue,
            status: ExamStatus.PUBLISHED,
            publishedAt: new Date(),
          },
          select: {
            id: true,
            title: true,
            type: true,
            templateType: true,
            questionCount: true,
            optionCount: true,
            sessionConfig: true,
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
        update: {
          uniquePrintCode: buildUniquePrintCode(exam.id, student),
        },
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
  return `simulacro-${compact}`;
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
  return `SIM-${caseTag}`
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '-')
    .slice(0, 48);
}

function buildStudentCode(courseCode: string, index: number): string {
  return `${courseCode}-${String(index + 1).padStart(2, '0')}`;
}

function buildQuestionProfiles(
  examDefinition: NormalizedExamDefinition,
): DemoQuestionProfile[] {
  const sessionConfig = examDefinition.sessionConfig;
  if (!sessionConfig) {
    throw new Error('La definicion demo del simulacro no trae sessionConfig.');
  }

  const profiles: DemoQuestionProfile[] = [];

  for (const session of sessionConfig.sessions) {
    for (const [sectionIndex, section] of session.sections.entries()) {
      for (let offset = 0; offset < section.questionCount; offset += 1) {
        profiles.push({
          questionNumber: section.questionStart + offset,
          sessionNumber: session.sessionNumber,
          sessionName: session.name,
          sectionCode: section.sectionCode,
          sectionOrder: sectionIndex + 1,
          subjectCode: section.subjectCode,
          subjectName: section.name,
          displayQuestionNumber: section.displayQuestionStart + offset,
          questionIndexInSection: offset + 1,
          optionLabels: [...section.optionLabels],
          scoreWeight: 1,
        });
      }
    }
  }

  return profiles.sort(
    (left, right) => left.questionNumber - right.questionNumber,
  );
}

function buildAnswerKey(
  questionProfiles: DemoQuestionProfile[],
): ExamAnswerKeyEntryItem[] {
  return questionProfiles.map((profile) => ({
    questionNumber: profile.questionNumber,
    correctOption:
      profile.optionLabels[
        ((profile.questionIndexInSection - 1) * 5 +
          profile.sessionNumber +
          profile.sectionOrder) %
          profile.optionLabels.length
      ],
    scoreWeight: profile.scoreWeight,
  }));
}

function buildStudentPlans(
  questionProfiles: DemoQuestionProfile[],
  answerKey: ExamAnswerKeyEntryItem[],
): StudentAnswerPlan[] {
  const answerKeyMap = new Map(
    answerKey.map((entry) => [entry.questionNumber, entry]),
  );

  return SIMULACRO_ICFES_DEMO_STUDENTS.map((blueprint, index) => ({
    scenario: blueprint.scenario,
    markedAnswers: buildStudentMarkedAnswers(
      index,
      blueprint,
      questionProfiles,
      answerKeyMap,
    ),
  }));
}

function buildStudentMarkedAnswers(
  studentIndex: number,
  blueprint: SimulacroDemoStudentBlueprint,
  questionProfiles: DemoQuestionProfile[],
  answerKeyMap: Map<number, ExamAnswerKeyEntryItem>,
): Partial<Record<number, AnswerOption[]>> {
  const markedAnswers: Partial<Record<number, AnswerOption[]>> = {};

  for (const profile of questionProfiles) {
    const answerKeyEntry = answerKeyMap.get(profile.questionNumber);
    if (!answerKeyEntry) {
      continue;
    }

    let selectedOptions: AnswerOption[];

    switch (studentIndex) {
      case 0:
        selectedOptions = [answerKeyEntry.correctOption];
        break;
      case 1:
        selectedOptions =
          profile.sessionNumber === 1
            ? [answerKeyEntry.correctOption]
            : [
                shiftOption(
                  answerKeyEntry.correctOption,
                  1,
                  profile.optionLabels,
                ),
              ];
        break;
      case 2:
        selectedOptions =
          profile.subjectCode === 'INGLES'
            ? [answerKeyEntry.correctOption]
            : [
                shiftOption(
                  answerKeyEntry.correctOption,
                  1,
                  profile.optionLabels,
                ),
              ];
        break;
      case 3:
        selectedOptions =
          profile.questionIndexInSection === 1
            ? []
            : [answerKeyEntry.correctOption];
        break;
      case 4:
        selectedOptions =
          profile.questionIndexInSection === 2
            ? []
            : profile.questionIndexInSection === 4
              ? [
                  answerKeyEntry.correctOption,
                  shiftOption(
                    answerKeyEntry.correctOption,
                    1,
                    profile.optionLabels,
                  ),
                ]
              : profile.questionIndexInSection % 11 === 0
                ? [
                    shiftOption(
                      answerKeyEntry.correctOption,
                      1,
                      profile.optionLabels,
                    ),
                  ]
                : [answerKeyEntry.correctOption];
        break;
      case 5:
        selectedOptions = buildMixedRealisticSelection(
          profile,
          answerKeyEntry.correctOption,
        );
        break;
      default:
        selectedOptions = [answerKeyEntry.correctOption];
    }

    markedAnswers[profile.questionNumber] = selectedOptions;
  }

  return markedAnswers;
}

function buildMixedRealisticSelection(
  profile: DemoQuestionProfile,
  correctOption: AnswerOption,
): AnswerOption[] {
  switch (profile.subjectCode) {
    case 'MATEMATICAS':
      return profile.questionIndexInSection % 5 === 0
        ? [shiftOption(correctOption, 1, profile.optionLabels)]
        : [correctOption];
    case 'LECTURA_CRITICA':
      return profile.questionIndexInSection % 8 === 0 ? [] : [correctOption];
    case 'CIENCIAS_NATURALES':
      return profile.questionIndexInSection % 7 === 0
        ? [shiftOption(correctOption, 2, profile.optionLabels)]
        : [correctOption];
    case 'SOCIALES_CIUDADANAS':
      return profile.sessionNumber === 2 &&
        profile.questionIndexInSection % 6 === 0
        ? [shiftOption(correctOption, 1, profile.optionLabels)]
        : [correctOption];
    case 'INGLES':
      return profile.questionIndexInSection % 9 === 0
        ? [shiftOption(correctOption, 1, profile.optionLabels)]
        : [correctOption];
    default:
      return [correctOption];
  }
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

function buildUniquePrintCode(
  examId: string,
  student: { id: string; studentCode: string },
): string {
  return `EVL-${examId.toUpperCase()}-${student.studentCode.toUpperCase()}-${student.id.toUpperCase()}`;
}

function buildExpectedStudentResult(input: {
  sheet: RenderableExamSheetItem;
  plan: StudentAnswerPlan | undefined;
  questionProfiles: DemoQuestionProfile[];
  answerKey: ExamAnswerKeyEntryItem[];
  answerKeyBreakdown: ExamAnswerKeyBreakdown;
  templateType: ExamTemplateType;
}): ExpectedStudentResult {
  const answerKeyMap = new Map(
    input.answerKey.map((entry) => [entry.questionNumber, entry]),
  );
  const sessionMetrics = new Map<
    number,
    ExpectedSessionResult & { requiresManualReview: boolean }
  >();
  const subjectMetrics = new Map<
    string,
    ExpectedSubjectResult & { requiresManualReview: boolean }
  >();

  for (const session of input.answerKeyBreakdown.sessions) {
    sessionMetrics.set(session.sessionNumber, {
      sessionNumber: session.sessionNumber,
      name: session.name,
      score: 0,
      maxScore: session.totalWeight,
      percentage: 0,
      correctCount: 0,
      incorrectCount: 0,
      blankCount: 0,
      multipleCount: 0,
      detectedCount: 0,
      requiresManualReview: false,
    });
  }

  for (const subject of input.answerKeyBreakdown.subjects) {
    subjectMetrics.set(subject.subjectCode, {
      subjectCode: subject.subjectCode,
      name: subject.name,
      sessionNumbers: [...subject.sessionNumbers],
      icfesComponentWeight: subject.icfesComponentWeight,
      includedInEstimatedGlobal: subject.includedInEstimatedGlobal,
      score: 0,
      maxScore: subject.totalWeight,
      percentage: 0,
      correctCount: 0,
      incorrectCount: 0,
      blankCount: 0,
      multipleCount: 0,
      detectedCount: 0,
      requiresManualReview: false,
    });
  }

  const totalSummary: ResultSummary = {
    score: 0,
    maxScore: input.answerKey.reduce(
      (sum, entry) => sum + entry.scoreWeight,
      0,
    ),
    percentage: 0,
    correctCount: 0,
    incorrectCount: 0,
    blankCount: 0,
    multipleCount: 0,
    detectedCount: 0,
    requiresManualReview: false,
  };

  const answers: ExpectedQuestionResult[] = input.questionProfiles.map(
    (profile) => {
      const answerKeyEntry = answerKeyMap.get(profile.questionNumber);
      if (!answerKeyEntry) {
        throw new Error(
          `Falta la clave para la pregunta ${profile.questionNumber}.`,
        );
      }

      const selectedOptions =
        input.plan?.markedAnswers[profile.questionNumber] ?? [];
      const state =
        selectedOptions.length === 0
          ? 'blank'
          : selectedOptions.length === 1
            ? 'filled'
            : 'multiple';
      const isCorrect =
        state === 'filled'
          ? selectedOptions[0] === answerKeyEntry.correctOption
          : null;

      const summaryTargets = [
        totalSummary,
        sessionMetrics.get(profile.sessionNumber),
        subjectMetrics.get(profile.subjectCode),
      ].filter(Boolean) as Array<
        ResultSummary & { requiresManualReview: boolean }
      >;

      for (const target of summaryTargets) {
        if (state === 'filled') {
          target.detectedCount += 1;
          if (isCorrect) {
            target.correctCount += 1;
            target.score += answerKeyEntry.scoreWeight;
          } else {
            target.incorrectCount += 1;
          }
        } else if (state === 'blank') {
          target.blankCount += 1;
        } else {
          target.multipleCount += 1;
          target.requiresManualReview = true;
        }
      }

      return {
        questionNumber: profile.questionNumber,
        sessionNumber: profile.sessionNumber,
        sessionName: profile.sessionName,
        sectionCode: profile.sectionCode,
        subjectCode: profile.subjectCode,
        subjectName: profile.subjectName,
        displayQuestionNumber: profile.displayQuestionNumber,
        correctOption: answerKeyEntry.correctOption,
        optionLabels: [...profile.optionLabels],
        selectedOptions,
        state,
        isCorrect,
      };
    },
  );

  finalizeSummary(totalSummary);
  totalSummary.requiresManualReview = totalSummary.multipleCount > 0;

  const sessions = Array.from(sessionMetrics.values())
    .map((session) => {
      finalizeSummary(session);
      session.requiresManualReview = session.multipleCount > 0;
      return session;
    })
    .sort((left, right) => left.sessionNumber - right.sessionNumber);

  const subjects = Array.from(subjectMetrics.values())
    .map((subject) => {
      finalizeSummary(subject);
      subject.requiresManualReview = subject.multipleCount > 0;
      return subject;
    })
    .sort((left, right) => left.subjectCode.localeCompare(right.subjectCode));

  const estimatedGlobal = buildEstimatedGlobalResult(
    input.answerKeyBreakdown,
    subjects,
  );

  return {
    studentCode: input.sheet.student.studentCode,
    studentName: [input.sheet.student.firstName, input.sheet.student.lastName]
      .filter(Boolean)
      .join(' '),
    scenario: input.plan?.scenario ?? 'Sin escenario',
    examSheetId: input.sheet.id,
    uniquePrintCode: input.sheet.uniquePrintCode,
    barcodeValue: buildExamSheetBarcodeValue(input.sheet.id, input.templateType),
    summary: totalSummary,
    sessions,
    subjects,
    estimatedGlobal,
    answersCompact: answers
      .map((answer) => {
        const selected =
          answer.selectedOptions.length === 0
            ? '-'
            : answer.selectedOptions.join('+');
        return `S${answer.sessionNumber}-${String(answer.displayQuestionNumber).padStart(3, '0')}:${selected}`;
      })
      .join(' '),
    answers,
  };
}

function finalizeSummary(summary: ResultSummary): void {
  summary.score = Number(summary.score.toFixed(2));
  summary.maxScore = Number(summary.maxScore.toFixed(2));
  summary.percentage =
    summary.maxScore > 0
      ? Number(((summary.score / summary.maxScore) * 100).toFixed(2))
      : 0;
}

function buildEstimatedGlobalResult(
  answerKeyBreakdown: ExamAnswerKeyBreakdown,
  subjects: ExpectedSubjectResult[],
): EstimatedGlobalResult {
  const scoresBySubject = new Map(
    subjects.map((subject) => [subject.subjectCode, subject]),
  );

  if (!answerKeyBreakdown.estimatedGlobal.ready) {
    return {
      formula: answerKeyBreakdown.estimatedGlobal.formula,
      ready: false,
      score100: null,
      score500: null,
      availableSubjectCodes: [
        ...answerKeyBreakdown.estimatedGlobal.availableSubjectCodes,
      ],
      missingSubjectCodes: [
        ...answerKeyBreakdown.estimatedGlobal.missingSubjectCodes,
      ],
    };
  }

  let weightedScore = 0;
  let weightTotal = 0;

  for (const subjectCode of answerKeyBreakdown.estimatedGlobal
    .requiredSubjectCodes) {
    const subject = scoresBySubject.get(subjectCode);
    if (!subject || subject.icfesComponentWeight === null) {
      return {
        formula: answerKeyBreakdown.estimatedGlobal.formula,
        ready: false,
        score100: null,
        score500: null,
        availableSubjectCodes: [
          ...answerKeyBreakdown.estimatedGlobal.availableSubjectCodes,
        ],
        missingSubjectCodes: [
          ...answerKeyBreakdown.estimatedGlobal.missingSubjectCodes,
          subjectCode,
        ],
      };
    }

    weightedScore += subject.percentage * subject.icfesComponentWeight;
    weightTotal += subject.icfesComponentWeight;
  }

  const score100 =
    weightTotal > 0 ? Number((weightedScore / weightTotal).toFixed(2)) : null;
  const score500 = score100 === null ? null : Number((score100 * 5).toFixed(2));

  return {
    formula: answerKeyBreakdown.estimatedGlobal.formula,
    ready: score100 !== null,
    score100,
    score500,
    availableSubjectCodes: [
      ...answerKeyBreakdown.estimatedGlobal.availableSubjectCodes,
    ],
    missingSubjectCodes: [],
  };
}

function buildExpectedResultsCsv(
  expectedStudents: ExpectedStudentResult[],
  answerKeyBreakdown: ExamAnswerKeyBreakdown,
): string {
  const sessionColumns = answerKeyBreakdown.sessions.flatMap((session) => [
    `session_${session.sessionNumber}_score`,
    `session_${session.sessionNumber}_maxScore`,
    `session_${session.sessionNumber}_percentage`,
    `session_${session.sessionNumber}_blankCount`,
    `session_${session.sessionNumber}_multipleCount`,
  ]);
  const subjectColumns = answerKeyBreakdown.subjects.flatMap((subject) => [
    `subject_${subject.subjectCode}_score`,
    `subject_${subject.subjectCode}_maxScore`,
    `subject_${subject.subjectCode}_percentage`,
    `subject_${subject.subjectCode}_blankCount`,
    `subject_${subject.subjectCode}_multipleCount`,
  ]);

  const header = [
    'studentCode',
    'studentName',
    'scenario',
    'examSheetId',
    'barcodeValue',
    'totalScore',
    'totalMaxScore',
    'totalPercentage',
    'correctCount',
    'incorrectCount',
    'blankCount',
    'multipleCount',
    'requiresManualReview',
    ...sessionColumns,
    ...subjectColumns,
    'estimatedGlobal100',
    'estimatedGlobal500',
  ];

  const rows = expectedStudents.map((student) => {
    const sessionsByNumber = new Map(
      student.sessions.map((session) => [session.sessionNumber, session]),
    );
    const subjectsByCode = new Map(
      student.subjects.map((subject) => [subject.subjectCode, subject]),
    );

    return [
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
      ...answerKeyBreakdown.sessions.flatMap((session) => {
        const sessionResult = sessionsByNumber.get(session.sessionNumber);
        return [
          String(sessionResult?.score ?? 0),
          String(sessionResult?.maxScore ?? session.totalWeight),
          (sessionResult?.percentage ?? 0).toFixed(2),
          String(sessionResult?.blankCount ?? 0),
          String(sessionResult?.multipleCount ?? 0),
        ];
      }),
      ...answerKeyBreakdown.subjects.flatMap((subject) => {
        const subjectResult = subjectsByCode.get(subject.subjectCode);
        return [
          String(subjectResult?.score ?? 0),
          String(subjectResult?.maxScore ?? subject.totalWeight),
          (subjectResult?.percentage ?? 0).toFixed(2),
          String(subjectResult?.blankCount ?? 0),
          String(subjectResult?.multipleCount ?? 0),
        ];
      }),
      student.estimatedGlobal.score100?.toFixed(2) ?? '',
      student.estimatedGlobal.score500?.toFixed(2) ?? '',
    ];
  });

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
  templateType: ExamTemplateType;
  questionCount: number;
  optionsCount: number;
  answerKeyBreakdown: ExamAnswerKeyBreakdown;
  files: OutputFiles;
}): string {
  const sessionLines = input.answerKeyBreakdown.sessions.map((session) => {
    const sectionLabels = session.sections
      .map(
        (section) =>
          `${section.name} (${section.questionCount} preguntas, ${section.optionLabels.join('/')})`,
      )
      .join('; ');
    return `- Sesion ${session.sessionNumber}: ${session.questionCount} preguntas. ${sectionLabels}`;
  });

  return [
    'Evalio Simulacro ICFES test case',
    '',
    `Output: ${input.outputDir}`,
    `Organization: ${input.actor.organizationName} (${input.actor.organizationSlug})`,
    `User: ${input.actor.email}`,
    `Course: ${input.courseName} | code ${input.courseCode} | id ${input.courseId}`,
    `Exam: ${input.examTitle} | id ${input.examId}`,
    `Template: ${input.templateType}`,
    `Format: ${input.questionCount} preguntas / maximo ${input.optionsCount} opciones`,
    '',
    'Sesiones del demo:',
    ...sessionLines,
    '',
    'Files:',
    `- ${input.files.filledPdf}: hojas listas para imprimir`,
    `- ${input.files.blankPdf}: referencia en blanco del mismo simulacro`,
    `- ${input.files.expectedCsv}: resumen esperado por estudiante, sesion y materia`,
    `- ${input.files.answerKeyJson}: clave de respuestas usada para el demo`,
    `- ${input.files.sessionConfigJson}: configuracion normalizada de sesiones y materias`,
    `- ${input.files.manifest}: detalle por pregunta y escenarios esperados`,
    '',
    'Recommended print settings:',
    '- Tamano del papel: A4',
    '- Doble cara: desactivado',
    '- Copias por pagina: 1',
    '- Escala: 100% / tamano real',
    '- Si solo tienes papel Letter, usa "ajustar al area imprimible" como fallback',
    '',
    'Suggested flow:',
    '1. Imprime filled-answer-sheets.pdf',
    '2. Escanea cada hoja desde la app con el flujo guiado',
    '3. Compara score total, por sesion, por materia y global estimado contra expected-results.csv',
    '4. Usa manifest.json para revisar preguntas puntuales o diferencias en Ingles A-H',
    '5. Si quieres repetir sin reimprimir, usa --reset-tag para limpiar resultados y volver a empezar',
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
    console.error(
      '[evalio] Error inesperado al generar el caso de Simulacro ICFES.',
    );
    console.error(error);
  }

  process.exitCode = 1;
});

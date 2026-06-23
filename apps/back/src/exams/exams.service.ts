import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import {
  AnswerOption,
  ExamSheetStatus,
  ExamStatus,
  Prisma,
  type Course,
  type ExamSheet,
  type Student,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { buildExamAnswerKeyBreakdown } from './exam-answer-key-breakdown';
import { buildExamSheetsPdf } from './exam-sheets-pdf.builder';
import {
  type NormalizedExamDefinition,
  getAllowedOptionsForQuestion,
  normalizeExamDefinition,
} from './exam-configuration';
import { CreateExamDto } from './dto/create-exam.dto';
import { UpsertExamAnswerKeyDto } from './dto/upsert-exam-answer-key.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import type {
  ExamAnswerKeyEntryItem,
  ExamAnswerKeyResponse,
  ExamSheetGenerationResponse,
  ExamSheetItem,
  ExamSheetListResponse,
  ExamItem,
  ExamListResponse,
  ExamResponse,
  ExamWithRelations,
} from './exams.types';
import { examWithRelationsArgs } from './exams.types';

@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  async downloadSheetsPdf(
    organizationId: string,
    examId: string,
    sheetIdentifierFormat?: 'barcode' | 'qr',
  ): Promise<{ filename: string; buffer: Buffer }> {
    const exam = await this.findOwnedExamOrThrow(organizationId, examId);
    const examDefinition = this.parseExamDefinitionOrThrow(exam);

    const sheetGeneration = await this.generateSheets(organizationId, examId);

    if (sheetGeneration.data.length === 0) {
      throw new BadRequestException(
        'No se puede generar el PDF porque este examen todavía no tiene estudiantes asociados.',
      );
    }

    const pdfBytes = await buildExamSheetsPdf({
      exam: {
        id: exam.id,
        title: exam.title,
        type: examDefinition.type,
        templateType: examDefinition.templateType,
        totalQuestions: examDefinition.totalQuestions,
        optionsCount: examDefinition.optionsCount,
        sessionConfig: examDefinition.sessionConfig,
      },
      sheets: sheetGeneration.data,
      sheetIdentifierFormat,
    });

    return {
      filename: this.buildExamSheetsPdfFilename(exam.title, exam.id),
      buffer: Buffer.from(pdfBytes),
    };
  }

  async generateSheets(
    organizationId: string,
    examId: string,
  ): Promise<ExamSheetGenerationResponse> {
    const exam = await this.findOwnedExamOrThrow(organizationId, examId);

    const students = await this.prisma.student.findMany({
      where: {
        organizationId,
        courseId: exam.courseId,
      },
      orderBy: [{ studentCode: 'asc' }, { firstName: 'asc' }],
      select: {
        id: true,
        studentCode: true,
        firstName: true,
        lastName: true,
      },
    });

    if (students.length === 0) {
      return {
        message:
          'Este examen todavía no tiene estudiantes asociados. No se generaron hojas.',
        data: [],
        meta: {
          totalStudentsInCourse: 0,
          createdCount: 0,
          existingCount: 0,
        },
      };
    }

    const generationResult = await this.prisma.$transaction(async (tx) => {
      const existingSheets = await tx.examSheet.findMany({
        where: {
          examId: exam.id,
          student: {
            organizationId,
            courseId: exam.courseId,
          },
        },
        select: {
          id: true,
          studentId: true,
        },
      });

      const existingStudentIds = new Set(
        existingSheets.map((sheet) => sheet.studentId),
      );

      const studentsMissingSheets = students.filter(
        (student) => !existingStudentIds.has(student.id),
      );

      for (const student of studentsMissingSheets) {
        await tx.examSheet.create({
          data: {
            examId: exam.id,
            studentId: student.id,
            uniquePrintCode: this.buildUniquePrintCode(exam.id, student),
            status: ExamSheetStatus.GENERATED,
          },
        });
      }

      const sheets = await tx.examSheet.findMany({
        where: {
          examId: exam.id,
          student: {
            organizationId,
            courseId: exam.courseId,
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
          {
            createdAt: 'asc',
          },
        ],
      });

      return {
        sheets,
        createdCount: studentsMissingSheets.length,
      };
    });

    const createdCount = generationResult.createdCount;
    const existingCount = students.length - createdCount;

    return {
      message:
        createdCount > 0
          ? 'Hojas generadas correctamente.'
          : 'Las hojas ya estaban creadas para todos los estudiantes de este examen.',
      data: generationResult.sheets.map((sheet) => this.toExamSheetItem(sheet)),
      meta: {
        totalStudentsInCourse: students.length,
        createdCount,
        existingCount,
      },
    };
  }

  async listSheets(
    organizationId: string,
    examId: string,
  ): Promise<ExamSheetListResponse> {
    const exam = await this.findOwnedExamOrThrow(organizationId, examId);

    const sheets = await this.prisma.examSheet.findMany({
      where: {
        examId: exam.id,
        student: {
          organizationId,
          courseId: exam.courseId,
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
        {
          createdAt: 'asc',
        },
      ],
    });

    return {
      message: 'Hojas cargadas correctamente.',
      data: sheets.map((sheet) => this.toExamSheetItem(sheet)),
      meta: {
        total: sheets.length,
      },
    };
  }

  async upsertAnswerKey(
    organizationId: string,
    examId: string,
    upsertExamAnswerKeyDto: UpsertExamAnswerKeyDto,
  ): Promise<ExamAnswerKeyResponse> {
    const result = await this.prisma.$transaction(async (tx) => {
      const exam = await tx.exam.findFirst({
        where: {
          id: examId,
          organizationId,
        },
        select: {
          id: true,
          type: true,
          templateType: true,
          questionCount: true,
          optionCount: true,
          sessionConfig: true,
        },
      });

      if (!exam) {
        throw new NotFoundException('No encontramos el examen solicitado.');
      }

      const examDefinition = this.parseExamDefinitionOrThrow(exam);
      const normalizedAnswers = this.validateAndNormalizeAnswerKeyEntries(
        examDefinition,
        upsertExamAnswerKeyDto.answers,
      );

      const answerKey = await tx.examAnswerKey.upsert({
        where: { examId: exam.id },
        create: {
          examId: exam.id,
          answers: normalizedAnswers as unknown as Prisma.InputJsonValue,
        },
        update: {
          answers: normalizedAnswers as unknown as Prisma.InputJsonValue,
          version: {
            increment: 1,
          },
        },
      });

      return {
        exam,
        answerKey,
      };
    });

    return {
      message: 'Clave de respuestas guardada correctamente.',
      data: this.toExamAnswerKeyItem(
        result.answerKey,
        this.parseExamDefinitionOrThrow(result.exam),
      ),
    };
  }

  async getAnswerKey(
    organizationId: string,
    examId: string,
  ): Promise<ExamAnswerKeyResponse> {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        organizationId,
      },
      select: {
        id: true,
        type: true,
        templateType: true,
        questionCount: true,
        optionCount: true,
        sessionConfig: true,
      },
    });

    if (!exam) {
      throw new NotFoundException('No encontramos el examen solicitado.');
    }

    const answerKey = await this.prisma.examAnswerKey.findUnique({
      where: {
        examId: exam.id,
      },
    });

    if (!answerKey) {
      throw new NotFoundException(
        'Este examen todavía no tiene una clave guardada.',
      );
    }

    return {
      message: 'Clave de respuestas cargada correctamente.',
      data: this.toExamAnswerKeyItem(
        answerKey,
        this.parseExamDefinitionOrThrow(exam),
      ),
    };
  }

  async create(
    organizationId: string,
    createdByUserId: string,
    createExamDto: CreateExamDto,
  ): Promise<ExamResponse> {
    const courseId = await this.resolveCourseIdOrThrow(
      organizationId,
      createExamDto.courseId,
    );
    const examDefinition = normalizeExamDefinition({
      type: createExamDto.type,
      templateType: createExamDto.templateType,
      totalQuestions: createExamDto.totalQuestions,
      optionsCount: createExamDto.optionsCount,
      sessionConfig: createExamDto.sessionConfig,
    });

    const exam = await this.prisma.exam.create({
      data: {
        organizationId,
        courseId,
        createdByUserId,
        title: createExamDto.title.trim(),
        type: examDefinition.type,
        templateType: examDefinition.templateType,
        questionCount: examDefinition.totalQuestions,
        optionCount: examDefinition.optionsCount,
        sessionConfig: examDefinition.sessionConfig
          ? (examDefinition.sessionConfig as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        status: createExamDto.status,
        publishedAt:
          createExamDto.status === ExamStatus.PUBLISHED ? new Date() : null,
      },
      include: examWithRelationsArgs.include,
    });

    return {
      message: 'Examen creado correctamente.',
      data: this.toExamItem(exam),
    };
  }

  async findAll(organizationId: string): Promise<ExamListResponse> {
    const exams = await this.prisma.exam.findMany({
      where: { organizationId },
      include: examWithRelationsArgs.include,
      orderBy: [{ createdAt: 'desc' }, { title: 'asc' }],
    });

    return {
      message: 'Exámenes cargados correctamente.',
      data: exams.map((exam) => this.toExamItem(exam)),
      meta: {
        total: exams.length,
      },
    };
  }

  async findOne(organizationId: string, examId: string): Promise<ExamResponse> {
    const exam = await this.findOwnedExamOrThrow(organizationId, examId);

    return {
      message: 'Examen cargado correctamente.',
      data: this.toExamItem(exam),
    };
  }

  async update(
    organizationId: string,
    examId: string,
    updateExamDto: UpdateExamDto,
  ): Promise<ExamResponse> {
    const hasFieldsToUpdate =
      updateExamDto.title !== undefined ||
      updateExamDto.type !== undefined ||
      updateExamDto.templateType !== undefined ||
      updateExamDto.totalQuestions !== undefined ||
      updateExamDto.optionsCount !== undefined ||
      updateExamDto.sessionConfig !== undefined ||
      updateExamDto.status !== undefined ||
      updateExamDto.courseId !== undefined;

    if (!hasFieldsToUpdate) {
      throw new BadRequestException(
        'Debes cambiar al menos un dato del examen.',
      );
    }

    const existingExam = await this.findOwnedExamOrThrow(
      organizationId,
      examId,
    );
    const nextExamDefinition = normalizeExamDefinition({
      type: updateExamDto.type ?? existingExam.type,
      templateType: updateExamDto.templateType ?? existingExam.templateType,
      totalQuestions:
        updateExamDto.totalQuestions ?? existingExam.questionCount,
      optionsCount: updateExamDto.optionsCount ?? existingExam.optionCount,
      sessionConfig:
        updateExamDto.sessionConfig !== undefined
          ? updateExamDto.sessionConfig
          : existingExam.sessionConfig,
    });

    if (
      updateExamDto.type !== undefined ||
      updateExamDto.templateType !== undefined ||
      updateExamDto.totalQuestions !== undefined ||
      updateExamDto.optionsCount !== undefined ||
      updateExamDto.sessionConfig !== undefined
    ) {
      await this.assertAnswerKeyCompatibilityForExamUpdate(
        existingExam.id,
        nextExamDefinition,
      );
    }

    const courseId =
      updateExamDto.courseId !== undefined
        ? await this.resolveCourseIdOrThrow(
            organizationId,
            updateExamDto.courseId,
          )
        : existingExam.courseId;

    const status = updateExamDto.status ?? existingExam.status;

    const exam = await this.prisma.exam.update({
      where: { id: examId },
      data: {
        courseId,
        title:
          updateExamDto.title !== undefined
            ? updateExamDto.title.trim()
            : existingExam.title,
        type: nextExamDefinition.type,
        templateType: nextExamDefinition.templateType,
        questionCount: nextExamDefinition.totalQuestions,
        optionCount: nextExamDefinition.optionsCount,
        sessionConfig: nextExamDefinition.sessionConfig
          ? (nextExamDefinition.sessionConfig as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        status,
        publishedAt:
          status === ExamStatus.PUBLISHED && !existingExam.publishedAt
            ? new Date()
            : existingExam.publishedAt,
      },
      include: examWithRelationsArgs.include,
    });

    return {
      message: 'Examen actualizado correctamente.',
      data: this.toExamItem(exam),
    };
  }

  private async findOwnedExamOrThrow(
    organizationId: string,
    examId: string,
  ): Promise<ExamWithRelations> {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        organizationId,
      },
      include: examWithRelationsArgs.include,
    });

    if (!exam) {
      throw new NotFoundException('No encontramos el examen solicitado.');
    }

    return exam;
  }

  private async resolveCourseIdOrThrow(
    organizationId: string,
    courseId: string,
  ): Promise<string> {
    const normalizedCourseId = courseId.trim();
    const course = await this.findCourseInOrganizationOrThrow(
      organizationId,
      normalizedCourseId,
    );

    return course.id;
  }

  private async findCourseInOrganizationOrThrow(
    organizationId: string,
    courseId: string,
  ): Promise<Course> {
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        organizationId,
      },
    });

    if (!course) {
      throw new NotFoundException(
        'No encontramos ese curso en esta organización.',
      );
    }

    return course;
  }

  private async assertAnswerKeyCompatibilityForExamUpdate(
    examId: string,
    examDefinition: NormalizedExamDefinition,
  ): Promise<void> {
    const answerKey = await this.prisma.examAnswerKey.findUnique({
      where: { examId },
    });

    if (!answerKey) {
      return;
    }

    try {
      const storedAnswers = this.parseStoredAnswerKeyEntries(answerKey.answers);
      this.validateAndNormalizeAnswerKeyEntries(examDefinition, storedAnswers);
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof InternalServerErrorException
      ) {
        throw new BadRequestException(
          'La clave guardada no coincide con la nueva configuración del examen. Actualiza la clave primero o mantén la estructura actual de preguntas y opciones.',
        );
      }

      throw error;
    }
  }

  private validateAndNormalizeAnswerKeyEntries(
    examDefinition: NormalizedExamDefinition,
    answers: ExamAnswerKeyEntryItem[],
  ): ExamAnswerKeyEntryItem[] {
    if (answers.length !== examDefinition.totalQuestions) {
      throw new BadRequestException(
        `La clave debe incluir exactamente ${examDefinition.totalQuestions} preguntas.`,
      );
    }

    const duplicateQuestionNumbers = this.findDuplicateQuestionNumbers(answers);
    if (duplicateQuestionNumbers.length > 0) {
      throw new BadRequestException(
        `La clave tiene preguntas repetidas: ${duplicateQuestionNumbers.join(', ')}.`,
      );
    }

    const invalidQuestionNumbers = answers
      .map((answer) => answer.questionNumber)
      .filter(
        (questionNumber) =>
          questionNumber < 1 || questionNumber > examDefinition.totalQuestions,
      );

    if (invalidQuestionNumbers.length > 0) {
      throw new BadRequestException(
        `Los números de pregunta deben estar entre 1 y ${examDefinition.totalQuestions}. Valores no válidos: ${invalidQuestionNumbers.join(', ')}.`,
      );
    }

    const invalidOptions = answers
      .filter((answer) => {
        const allowedOptions = getAllowedOptionsForQuestion(
          examDefinition,
          answer.questionNumber,
        );

        return !allowedOptions.includes(answer.correctOption);
      })
      .map((answer) => {
        const allowedOptions = getAllowedOptionsForQuestion(
          examDefinition,
          answer.questionNumber,
        );

        return `${answer.questionNumber}:${answer.correctOption} (permitidas: ${allowedOptions.join(', ')})`;
      });

    if (invalidOptions.length > 0) {
      throw new BadRequestException(
        `Hay respuestas correctas no válidas para la configuración actual del examen: ${invalidOptions.join(', ')}.`,
      );
    }

    return answers
      .map((answer) => ({
        questionNumber: Number(answer.questionNumber),
        correctOption: answer.correctOption,
        scoreWeight: Number(answer.scoreWeight),
      }))
      .sort((left, right) => left.questionNumber - right.questionNumber);
  }

  private parseStoredAnswerKeyEntries(
    answers: Prisma.JsonValue,
  ): ExamAnswerKeyEntryItem[] {
    if (!Array.isArray(answers)) {
      throw new InternalServerErrorException(
        'La clave guardada tiene un formato inválido.',
      );
    }

    return answers.map((answer) => {
      if (
        typeof answer !== 'object' ||
        answer === null ||
        !('questionNumber' in answer) ||
        !('correctOption' in answer) ||
        !('scoreWeight' in answer)
      ) {
        throw new InternalServerErrorException(
          'La clave guardada tiene una estructura inválida.',
        );
      }

      return {
        questionNumber: Number(answer.questionNumber),
        correctOption: answer.correctOption as AnswerOption,
        scoreWeight: Number(answer.scoreWeight),
      };
    });
  }

  private findDuplicateQuestionNumbers(
    answers: ExamAnswerKeyEntryItem[],
  ): number[] {
    const seen = new Set<number>();
    const duplicates = new Set<number>();

    for (const answer of answers) {
      if (seen.has(answer.questionNumber)) {
        duplicates.add(answer.questionNumber);
      } else {
        seen.add(answer.questionNumber);
      }
    }

    return Array.from(duplicates).sort((left, right) => left - right);
  }

  private toExamAnswerKeyItem(
    answerKey: {
      id: string;
      examId: string;
      version: number;
      answers: Prisma.JsonValue;
      createdAt: Date;
      updatedAt: Date;
    },
    examDefinition: NormalizedExamDefinition,
  ) {
    return {
      id: answerKey.id,
      examId: answerKey.examId,
      version: answerKey.version,
      type: examDefinition.type,
      templateType: examDefinition.templateType,
      totalQuestions: examDefinition.totalQuestions,
      optionsCount: examDefinition.optionsCount,
      sessionConfig: examDefinition.sessionConfig,
      breakdown: buildExamAnswerKeyBreakdown(
        examDefinition,
        this.parseStoredAnswerKeyEntries(answerKey.answers),
      ),
      answers: this.parseStoredAnswerKeyEntries(answerKey.answers),
      createdAt: answerKey.createdAt.toISOString(),
      updatedAt: answerKey.updatedAt.toISOString(),
    };
  }

  private buildUniquePrintCode(
    examId: string,
    student: Pick<Student, 'studentCode'> & { id: string },
  ): string {
    return `EVL-${examId.toUpperCase()}-${student.studentCode.toUpperCase()}-${student.id.toUpperCase()}`;
  }

  private buildExamSheetsPdfFilename(title: string, examId: string): string {
    const normalizedTitle = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);

    return `${normalizedTitle || 'evalio-exam'}-${examId}-sheets.pdf`;
  }

  private toExamSheetItem(sheet: ExamSheetWithStudent): ExamSheetItem {
    return {
      id: sheet.id,
      examId: sheet.examId,
      studentId: sheet.studentId,
      uniquePrintCode: sheet.uniquePrintCode,
      status: sheet.status,
      pdfUrl: sheet.pdfUrl ?? null,
      student: {
        id: sheet.student.id,
        studentCode: sheet.student.studentCode,
        firstName: sheet.student.firstName,
        lastName: sheet.student.lastName ?? null,
      },
      createdAt: sheet.createdAt.toISOString(),
      updatedAt: sheet.updatedAt.toISOString(),
    };
  }

  private parseExamDefinitionOrThrow(
    exam: Pick<
      ExamWithRelations,
      | 'id'
      | 'type'
      | 'templateType'
      | 'questionCount'
      | 'optionCount'
      | 'sessionConfig'
    >,
  ): NormalizedExamDefinition {
    try {
      return normalizeExamDefinition({
        type: exam.type,
        templateType: exam.templateType,
        totalQuestions: exam.questionCount,
        optionsCount: exam.optionCount,
        sessionConfig: exam.sessionConfig,
      });
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new InternalServerErrorException(
          `El examen ${exam.id} tiene una configuración inválida en la base de datos.`,
        );
      }

      throw error;
    }
  }

  private toExamItem(exam: ExamWithRelations): ExamItem {
    const examDefinition = this.parseExamDefinitionOrThrow(exam);

    return {
      id: exam.id,
      organizationId: exam.organizationId,
      courseId: exam.courseId,
      createdByUserId: exam.createdByUserId,
      title: exam.title,
      type: examDefinition.type,
      templateType: examDefinition.templateType,
      totalQuestions: examDefinition.totalQuestions,
      optionsCount: examDefinition.optionsCount,
      sessionConfig: examDefinition.sessionConfig,
      status: exam.status,
      publishedAt: exam.publishedAt?.toISOString() ?? null,
      course: {
        id: exam.course.id,
        name: exam.course.name,
        code: exam.course.code,
      },
      createdByUser: {
        id: exam.createdByUser.id,
        fullName: exam.createdByUser.fullName,
        email: exam.createdByUser.email,
      },
      createdAt: exam.createdAt.toISOString(),
      updatedAt: exam.updatedAt.toISOString(),
    };
  }
}

type ExamSheetWithStudent = ExamSheet & {
  student: Pick<Student, 'id' | 'studentCode' | 'firstName' | 'lastName'>;
};

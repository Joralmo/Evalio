import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import {
  AnswerOption,
  ExamSheetStatus,
  ExamTemplateType,
  ExamType,
  Prisma,
  ReviewActionType,
  ScanAnswerStatus,
  ScanStatus,
} from '@prisma/client';
import type { ExamAnswerKeyEntryItem } from '../exams/exams.types';
import {
  type NormalizedExamDefinition,
  getAllowedOptionsForQuestion,
  normalizeExamDefinition,
} from '../exams/exam-configuration';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateScanDto } from './dto/create-scan.dto';
import { ReviewScanDto } from './dto/review-scan.dto';
import type {
  ScanDetailItem,
  ScanDetailRecord,
  ScanExamSheetItem,
  ScanGradeItem,
  ScanListItem,
  ScanListRecord,
  ScanListResponse,
  ScanResponse,
} from './scans.types';
import { scanDetailArgs, scanListArgs } from './scans.types';

interface UploadedScanFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

interface ScanImageFile {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}

interface NormalizedReviewAnswer {
  questionNumber: number;
  markedOption: AnswerOption | null;
  status: ScanAnswerStatus;
  confidence: number | null;
}

interface GradeCalculationResult {
  score: number;
  maxScore: number;
  correctCount: number;
  incorrectCount: number;
  blankCount: number;
  finalAnswers: Array<{
    questionNumber: number;
    markedOption: AnswerOption | null;
    status: ScanAnswerStatus;
    correctOption: AnswerOption;
    scoreWeight: number;
    isCorrect: boolean;
    scoreAwarded: number;
  }>;
}

interface PreviousScanAnswerSnapshot {
  questionNumber: number;
  markedOption: AnswerOption | null;
  status: ScanAnswerStatus;
  confidence: number | null;
}

interface ScanReviewOutcome {
  message: string;
  emitGradeGenerated: boolean;
}

type ScanGradeRecord = NonNullable<
  NonNullable<ScanDetailRecord['examSheet']>['grade']
>;

const scanStatusUploaded = 'UPLOADED' as unknown as ScanStatus;
const scanStatusGraded = 'GRADED' as unknown as ScanStatus;

@Injectable()
export class ScansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  async create(
    organizationId: string,
    scannedByUserId: string,
    createScanDto: CreateScanDto,
    uploadedFile: UploadedScanFile,
  ): Promise<ScanResponse> {
    const exam = await this.findOwnedExamOrThrow(
      organizationId,
      createScanDto.examId,
    );
    const providedExamSheet = createScanDto.examSheetId
      ? await this.findOwnedExamSheetForExamOrThrow(
          organizationId,
          exam.id,
          createScanDto.examSheetId,
        )
      : null;

    this.validateUploadedFile(uploadedFile);

    const existingScan = await this.findExistingScanByClientId(
      createScanDto.clientScanId,
    );

    if (existingScan) {
      if (existingScan.exam.organizationId !== organizationId) {
        throw new ConflictException(
          'Ya existe una captura con este identificador.',
        );
      }

      return {
        message: 'Esta captura ya había sido enviada antes.',
        data: this.toScanDetailItem(existingScan),
      };
    }

    const createdScan = await this.prisma.scan.create({
      data: {
        examId: exam.id,
        examSheetId: providedExamSheet?.id ?? null,
        clientScanId: createScanDto.clientScanId,
        scannedByUserId,
        status: scanStatusUploaded,
        scannedAt: this.resolveDateOrNow(
          createScanDto.scannedAt ?? createScanDto.capturedAt,
          'scannedAt',
        ),
        deviceInfo: this.normalizeOptionalString(createScanDto.deviceInfo),
        originalFileName: uploadedFile.originalname,
        originalMimeType: uploadedFile.mimetype,
        fileSizeBytes: uploadedFile.size,
      },
    });

    const imageUrl = await this.persistUploadedFile(
      createdScan.id,
      uploadedFile,
    );

    await this.prisma.scan.update({
      where: {
        id: createdScan.id,
      },
      data: {
        imageUrl,
      },
    });

    if (providedExamSheet) {
      await this.prisma.examSheet.update({
        where: {
          id: providedExamSheet.id,
        },
        data: {
          uploadedAt: createdScan.scannedAt ?? new Date(),
          status: this.resolveUploadedExamSheetStatus(providedExamSheet.status),
        },
      });
    }

    const persistedScan = await this.findOwnedScanOrThrow(
      organizationId,
      createdScan.id,
    );
    this.realtimeGateway.emitScanCreated(
      this.buildScanSocketPayload(persistedScan),
    );

    return {
      message: 'Captura recibida correctamente.',
      data: this.toScanDetailItem(persistedScan),
    };
  }

  async findImage(
    organizationId: string,
    scanId: string,
  ): Promise<ScanImageFile> {
    const scan = await this.prisma.scan.findUnique({
      where: {
        id: scanId,
      },
      select: {
        imageUrl: true,
        originalFileName: true,
        originalMimeType: true,
        exam: {
          select: {
            organizationId: true,
          },
        },
      },
    });

    if (
      !scan ||
      scan.exam.organizationId !== organizationId ||
      !scan.imageUrl
    ) {
      throw new NotFoundException('No encontramos la imagen de esta captura.');
    }

    const storageProvider =
      this.configService.get<string>('storage.provider') ?? 'local';

    if (storageProvider !== 'local') {
      throw new InternalServerErrorException(
        'El almacenamiento configurado no está disponible en este entorno.',
      );
    }

    const localBasePath =
      this.configService.get<string>('storage.localBasePath') ?? 'uploads';
    const uploadsDirectory = resolve(process.cwd(), localBasePath, 'scans');
    const persistedFileName = basename(scan.imageUrl);
    const absolutePath = resolve(uploadsDirectory, persistedFileName);

    try {
      const buffer = await readFile(absolutePath);

      return {
        buffer,
        fileName: scan.originalFileName ?? persistedFileName,
        mimeType: scan.originalMimeType ?? 'application/octet-stream',
      };
    } catch {
      throw new NotFoundException('No encontramos la imagen de esta captura.');
    }
  }

  async findByExam(
    organizationId: string,
    examId?: string,
  ): Promise<ScanListResponse> {
    if (examId) {
      await this.findOwnedExamOrThrow(organizationId, examId);
    }

    const scans = await this.prisma.scan.findMany({
      where: {
        ...(examId && { examId }),
        exam: {
          organizationId,
        },
      },
      include: scanListArgs.include,
      orderBy: [{ scannedAt: 'desc' }, { createdAt: 'desc' }],
    });

    return {
      message: 'Capturas cargadas correctamente.',
      data: scans.map((scan) => this.toScanListItem(scan)),
      meta: {
        total: scans.length,
      },
    };
  }

  async findOne(organizationId: string, scanId: string): Promise<ScanResponse> {
    const scan = await this.findOwnedScanOrThrow(organizationId, scanId);

    return {
      message: 'Captura cargada correctamente.',
      data: this.toScanDetailItem(scan),
    };
  }

  async review(
    organizationId: string,
    reviewedByUserId: string,
    scanId: string,
    reviewScanDto: ReviewScanDto,
  ): Promise<ScanResponse> {
    const reviewedAt = this.resolveDateOrNow(
      reviewScanDto.reviewedAt,
      'reviewedAt',
    );
    const notes = this.normalizeOptionalString(reviewScanDto.notes);

    const reviewOutcome = await this.prisma.$transaction(async (tx) => {
      const scan = await tx.scan.findFirst({
        where: {
          id: scanId,
          exam: {
            organizationId,
          },
        },
        include: {
          exam: {
            select: {
              id: true,
              organizationId: true,
              courseId: true,
              type: true,
              templateType: true,
              questionCount: true,
              optionCount: true,
              sessionConfig: true,
              answerKey: true,
            },
          },
          examSheet: {
            select: {
              id: true,
              studentId: true,
            },
          },
          scanAnswers: {
            orderBy: {
              questionNumber: 'asc',
            },
          },
        },
      });

      if (!scan) {
        throw new NotFoundException('No encontramos la captura solicitada.');
      }

      if (!scan.exam.answerKey) {
        throw new BadRequestException(
          'Este examen necesita una clave de respuestas antes de revisar una captura.',
        );
      }

      const examDefinition = this.parseExamDefinitionOrThrow(scan.exam);
      const answerKeyEntries = this.parseStoredAnswerKeyEntries(
        scan.exam.answerKey.answers,
      );
      const normalizedAnswers = this.validateAndNormalizeReviewAnswers(
        examDefinition,
        reviewScanDto.answers,
      );
      const targetSheet = await this.resolveExamSheetForReview(
        tx,
        organizationId,
        scan.exam,
        reviewScanDto,
      );
      const gradeCalculation = this.calculateGrade(
        answerKeyEntries,
        normalizedAnswers,
      );

      const previousAnswers: PreviousScanAnswerSnapshot[] =
        scan.scanAnswers.map((answer) => ({
          questionNumber: answer.questionNumber,
          markedOption: answer.markedOption,
          status: answer.status,
          confidence: answer.confidence,
        }));

      const previousGrade = await tx.grade.findUnique({
        where: {
          examSheetId: targetSheet.id,
        },
        select: {
          id: true,
          basedOnScanId: true,
          isFinal: true,
          score: true,
          maxScore: true,
          correctCount: true,
          incorrectCount: true,
          blankCount: true,
          gradedAt: true,
          reviewedAt: true,
        },
      });

      await tx.scanAnswer.deleteMany({
        where: {
          scanId: scan.id,
        },
      });

      await tx.scanAnswer.createMany({
        data: normalizedAnswers.map((answer) => ({
          scanId: scan.id,
          questionNumber: answer.questionNumber,
          markedOption: answer.markedOption,
          status: answer.status,
          confidence: answer.confidence,
        })),
      });

      const hasConflictingFinalGrade =
        previousGrade?.isFinal === true &&
        previousGrade.basedOnScanId !== scan.id;

      if (hasConflictingFinalGrade) {
        await tx.scan.update({
          where: {
            id: scan.id,
          },
          data: {
            examSheetId: targetSheet.id,
            status: ScanStatus.NEEDS_REVIEW,
            processedAt: reviewedAt,
          },
        });

        await tx.reviewAction.create({
          data: {
            examSheetId: targetSheet.id,
            performedByUserId: reviewedByUserId,
            gradeId: previousGrade.id,
            scanId: scan.id,
            actionType: ReviewActionType.SHEET_FLAGGED,
            notes:
              notes ??
              'Ya existe un resultado final para esta hoja. Esta captura quedó apartada para revisión.',
            previousValue: {
              existingFinalGradeId: previousGrade.id,
              existingBasedOnScanId: previousGrade.basedOnScanId,
              existingScore: previousGrade.score.toString(),
              existingMaxScore: previousGrade.maxScore.toString(),
              existingCorrectCount: previousGrade.correctCount,
              existingIncorrectCount: previousGrade.incorrectCount,
              existingBlankCount: previousGrade.blankCount,
              existingGradedAt: previousGrade.gradedAt.toISOString(),
              existingReviewedAt:
                previousGrade.reviewedAt?.toISOString() ?? null,
            } as Prisma.InputJsonValue,
            newValue: {
              flaggedScanId: scan.id,
              status: ScanStatus.NEEDS_REVIEW,
              examSheetId: targetSheet.id,
              studentId: targetSheet.student.id,
              answers: normalizedAnswers,
              duplicatePolicy:
                'KEEP_EXISTING_FINAL_GRADE_AND_SEND_NEW_SCAN_TO_REVIEW',
            } as unknown as Prisma.InputJsonValue,
          },
        });

        const questionReviewActions = this.buildQuestionReviewActions({
          examSheetId: targetSheet.id,
          performedByUserId: reviewedByUserId,
          gradeId: previousGrade.id,
          scanId: scan.id,
          previousAnswers,
          nextAnswers: normalizedAnswers,
        });

        if (questionReviewActions.length > 0) {
          await tx.reviewAction.createMany({
            data: questionReviewActions,
          });
        }

        if (notes) {
          await tx.reviewAction.create({
            data: {
              examSheetId: targetSheet.id,
              performedByUserId: reviewedByUserId,
              gradeId: previousGrade.id,
              scanId: scan.id,
              actionType: ReviewActionType.NOTE_ADDED,
              notes,
              previousValue: Prisma.JsonNull,
              newValue: {
                notes,
              } as Prisma.InputJsonValue,
            },
          });
        }

        return {
          message:
            'Ya existe un resultado final para esta hoja. La nueva captura quedó pendiente de revisión y se conservó el resultado anterior.',
          emitGradeGenerated: false,
        } satisfies ScanReviewOutcome;
      }

      const staleGrades = await tx.grade.findMany({
        where: {
          basedOnScanId: scan.id,
          examSheetId: {
            not: targetSheet.id,
          },
        },
        select: {
          id: true,
          examSheetId: true,
          score: true,
        },
      });

      if (staleGrades.length > 0) {
        await tx.grade.deleteMany({
          where: {
            id: {
              in: staleGrades.map((grade) => grade.id),
            },
          },
        });
      }

      await tx.scan.update({
        where: {
          id: scan.id,
        },
        data: {
          examSheetId: targetSheet.id,
          status: scanStatusGraded,
          processedAt: reviewedAt,
        },
      });

      await tx.examSheet.update({
        where: {
          id: targetSheet.id,
        },
        data: {
          status: ExamSheetStatus.GRADED,
          processedAt: reviewedAt,
        },
      });

      const grade = await tx.grade.upsert({
        where: {
          examSheetId: targetSheet.id,
        },
        create: {
          examSheetId: targetSheet.id,
          basedOnScanId: scan.id,
          score: new Prisma.Decimal(gradeCalculation.score.toFixed(2)),
          maxScore: new Prisma.Decimal(gradeCalculation.maxScore.toFixed(2)),
          correctCount: gradeCalculation.correctCount,
          incorrectCount: gradeCalculation.incorrectCount,
          blankCount: gradeCalculation.blankCount,
          finalAnswers:
            gradeCalculation.finalAnswers as unknown as Prisma.InputJsonValue,
          requiresReview: false,
          isFinal: true,
          gradedAt: reviewedAt,
          reviewedAt,
        },
        update: {
          basedOnScanId: scan.id,
          score: new Prisma.Decimal(gradeCalculation.score.toFixed(2)),
          maxScore: new Prisma.Decimal(gradeCalculation.maxScore.toFixed(2)),
          correctCount: gradeCalculation.correctCount,
          incorrectCount: gradeCalculation.incorrectCount,
          blankCount: gradeCalculation.blankCount,
          finalAnswers:
            gradeCalculation.finalAnswers as unknown as Prisma.InputJsonValue,
          requiresReview: false,
          isFinal: true,
          gradedAt: reviewedAt,
          reviewedAt,
        },
      });

      const questionReviewActions = this.buildQuestionReviewActions({
        examSheetId: targetSheet.id,
        performedByUserId: reviewedByUserId,
        gradeId: grade.id,
        scanId: scan.id,
        previousAnswers,
        nextAnswers: normalizedAnswers,
      });

      const reviewActions: Prisma.ReviewActionCreateManyInput[] = [
        ...questionReviewActions,
        {
          examSheetId: targetSheet.id,
          performedByUserId: reviewedByUserId,
          gradeId: grade.id,
          scanId: scan.id,
          actionType: ReviewActionType.ANSWER_OVERRIDE,
          notes,
          previousValue: {
            previousExamSheetId: scan.examSheetId,
            previousStudentId: scan.examSheet?.studentId ?? null,
            changedQuestions: questionReviewActions.map(
              (action) => action.questionNumber,
            ),
          } as Prisma.InputJsonValue,
          newValue: {
            examSheetId: targetSheet.id,
            studentId: targetSheet.student.id,
            totalRecordedAnswerChanges: questionReviewActions.length,
          } as unknown as Prisma.InputJsonValue,
        },
        {
          examSheetId: targetSheet.id,
          performedByUserId: reviewedByUserId,
          gradeId: grade.id,
          scanId: scan.id,
          actionType: ReviewActionType.GRADE_RECALCULATED,
          notes,
          previousValue: previousGrade
            ? ({
                score: previousGrade.score.toString(),
                maxScore: previousGrade.maxScore.toString(),
                correctCount: previousGrade.correctCount,
                incorrectCount: previousGrade.incorrectCount,
                blankCount: previousGrade.blankCount,
              } as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          newValue: {
            score: gradeCalculation.score.toFixed(2),
            maxScore: gradeCalculation.maxScore.toFixed(2),
            correctCount: gradeCalculation.correctCount,
            incorrectCount: gradeCalculation.incorrectCount,
            blankCount: gradeCalculation.blankCount,
            removedStaleGrades: staleGrades.map((staleGrade) => ({
              examSheetId: staleGrade.examSheetId,
              score: staleGrade.score.toString(),
            })),
          } as Prisma.InputJsonValue,
        },
        {
          examSheetId: targetSheet.id,
          performedByUserId: reviewedByUserId,
          gradeId: grade.id,
          scanId: scan.id,
          actionType: ReviewActionType.SCAN_ACCEPTED,
          notes,
          previousValue: {
            previousStatus: scan.status,
          } as Prisma.InputJsonValue,
          newValue: {
            status: scanStatusGraded,
            reviewedAt: reviewedAt.toISOString(),
          } as Prisma.InputJsonValue,
        },
      ];

      if (notes) {
        reviewActions.push({
          examSheetId: targetSheet.id,
          performedByUserId: reviewedByUserId,
          gradeId: grade.id,
          scanId: scan.id,
          actionType: ReviewActionType.NOTE_ADDED,
          notes,
          previousValue: Prisma.JsonNull,
          newValue: {
            notes,
          } as Prisma.InputJsonValue,
        });
      }

      await tx.reviewAction.createMany({
        data: reviewActions,
      });
      return {
        message: 'Captura revisada correctamente.',
        emitGradeGenerated: true,
      } satisfies ScanReviewOutcome;
    });

    const updatedScan = await this.findOwnedScanOrThrow(organizationId, scanId);
    this.realtimeGateway.emitScanReviewed(
      this.buildScanSocketPayload(updatedScan),
    );

    if (reviewOutcome.emitGradeGenerated && updatedScan.examSheet?.grade) {
      this.realtimeGateway.emitGradeGenerated(
        this.buildGradeSocketPayload(updatedScan),
      );
    }

    return {
      message: reviewOutcome.message,
      data: this.toScanDetailItem(updatedScan),
    };
  }

  private async findOwnedExamOrThrow(
    organizationId: string,
    examId: string,
  ): Promise<{
    id: string;
  }> {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!exam) {
      throw new NotFoundException('No encontramos el examen solicitado.');
    }

    return exam;
  }

  private async findOwnedExamSheetForExamOrThrow(
    organizationId: string,
    examId: string,
    examSheetId: string,
  ): Promise<{
    id: string;
    status: ExamSheetStatus;
  }> {
    const examSheet = await this.prisma.examSheet.findFirst({
      where: {
        id: examSheetId,
        examId,
        student: {
          organizationId,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!examSheet) {
      throw new NotFoundException(
        'No encontramos la hoja del examen asociada a esta captura.',
      );
    }

    return examSheet;
  }

  private resolveUploadedExamSheetStatus(
    currentStatus: ExamSheetStatus,
  ): ExamSheetStatus {
    switch (currentStatus) {
      case ExamSheetStatus.GRADED:
      case ExamSheetStatus.REVIEWED:
        return currentStatus;
      default:
        return ExamSheetStatus.UPLOADED;
    }
  }

  private async findExistingScanByClientId(
    clientScanId: string,
  ): Promise<ScanDetailRecord | null> {
    return this.prisma.scan.findUnique({
      where: {
        clientScanId,
      },
      include: scanDetailArgs.include,
    });
  }

  private async findOwnedScanOrThrow(
    organizationId: string,
    scanId: string,
  ): Promise<ScanDetailRecord> {
    const scan = await this.prisma.scan.findFirst({
      where: {
        id: scanId,
        exam: {
          organizationId,
        },
      },
      include: scanDetailArgs.include,
    });

    if (!scan) {
      throw new NotFoundException('No encontramos la captura solicitada.');
    }

    return scan;
  }

  private validateUploadedFile(uploadedFile: UploadedScanFile): void {
    if (uploadedFile.size <= 0) {
      throw new BadRequestException('La imagen está vacía.');
    }

    const normalizedMimeType = uploadedFile.mimetype.toLowerCase();
    const normalizedFileName = uploadedFile.originalname.toLowerCase();
    const hasImageExtension = /\.(jpg|jpeg|png|heic|heif|webp)$/i.test(
      normalizedFileName,
    );

    if (!normalizedMimeType.startsWith('image/') && !hasImageExtension) {
      throw new BadRequestException('El archivo debe ser una imagen.');
    }
  }

  private resolveDateOrNow(
    rawDate: string | undefined,
    fieldName: string,
  ): Date {
    if (!rawDate) {
      return new Date();
    }

    const parsedDate = new Date(rawDate);

    if (Number.isNaN(parsedDate.getTime())) {
      throw new BadRequestException(
        `La fecha indicada en ${fieldName} no es válida.`,
      );
    }

    return parsedDate;
  }

  private normalizeOptionalString(value?: string): string | null {
    if (!value) {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private async resolveExamSheetForReview(
    tx: Prisma.TransactionClient,
    organizationId: string,
    exam: {
      id: string;
      courseId: string;
    },
    reviewScanDto: ReviewScanDto,
  ): Promise<ScanExamSheetItem> {
    if (!reviewScanDto.examSheetId && !reviewScanDto.studentId) {
      throw new BadRequestException(
        'Debes indicar una hoja o un estudiante para revisar esta captura.',
      );
    }

    if (reviewScanDto.examSheetId) {
      const examSheet = await tx.examSheet.findFirst({
        where: {
          id: reviewScanDto.examSheetId,
          examId: exam.id,
          student: {
            organizationId,
          },
        },
        select: {
          id: true,
          uniquePrintCode: true,
          status: true,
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

      if (!examSheet) {
        throw new NotFoundException('No encontramos la hoja solicitada.');
      }

      if (
        reviewScanDto.studentId !== undefined &&
        examSheet.student.id !== reviewScanDto.studentId
      ) {
        throw new BadRequestException(
          'El estudiante no coincide con la hoja seleccionada.',
        );
      }

      return {
        id: examSheet.id,
        uniquePrintCode: examSheet.uniquePrintCode,
        status: examSheet.status,
        student: {
          id: examSheet.student.id,
          studentCode: examSheet.student.studentCode,
          firstName: examSheet.student.firstName,
          lastName: examSheet.student.lastName ?? null,
        },
      };
    }

    const student = await tx.student.findFirst({
      where: {
        id: reviewScanDto.studentId,
        organizationId,
      },
      select: {
        id: true,
        courseId: true,
        studentCode: true,
        firstName: true,
        lastName: true,
      },
    });

    if (!student) {
      throw new NotFoundException('No encontramos el estudiante solicitado.');
    }

    const existingExamSheet = await tx.examSheet.findUnique({
      where: {
        examId_studentId: {
          examId: exam.id,
          studentId: student.id,
        },
      },
      select: {
        id: true,
        uniquePrintCode: true,
        status: true,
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

    if (existingExamSheet) {
      return {
        id: existingExamSheet.id,
        uniquePrintCode: existingExamSheet.uniquePrintCode,
        status: existingExamSheet.status,
        student: {
          id: existingExamSheet.student.id,
          studentCode: existingExamSheet.student.studentCode,
          firstName: existingExamSheet.student.firstName,
          lastName: existingExamSheet.student.lastName ?? null,
        },
      };
    }

    if (student.courseId !== exam.courseId) {
      throw new BadRequestException(
        'El estudiante no pertenece al curso de este examen.',
      );
    }

    const createdExamSheet = await tx.examSheet.create({
      data: {
        examId: exam.id,
        studentId: student.id,
        uniquePrintCode: this.buildUniquePrintCode(exam.id, student),
        status: ExamSheetStatus.UPLOADED,
      },
      select: {
        id: true,
        uniquePrintCode: true,
        status: true,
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

    return {
      id: createdExamSheet.id,
      uniquePrintCode: createdExamSheet.uniquePrintCode,
      status: createdExamSheet.status,
      student: {
        id: createdExamSheet.student.id,
        studentCode: createdExamSheet.student.studentCode,
        firstName: createdExamSheet.student.firstName,
        lastName: createdExamSheet.student.lastName ?? null,
      },
    };
  }

  private parseExamDefinitionOrThrow(exam: {
    id: string;
    type: ExamType;
    templateType: ExamTemplateType;
    questionCount: number;
    optionCount: number;
    sessionConfig: Prisma.JsonValue | null;
  }): NormalizedExamDefinition {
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

  private validateAndNormalizeReviewAnswers(
    examDefinition: NormalizedExamDefinition,
    answers: ReviewScanDto['answers'],
  ): NormalizedReviewAnswer[] {
    if (answers.length !== examDefinition.totalQuestions) {
      throw new BadRequestException(
        `Debes registrar exactamente ${examDefinition.totalQuestions} respuestas.`,
      );
    }

    const seenQuestions = new Set<number>();
    const duplicateQuestions = new Set<number>();

    const normalizedAnswers = answers.map((answer) => {
      if (seenQuestions.has(answer.questionNumber)) {
        duplicateQuestions.add(answer.questionNumber);
      } else {
        seenQuestions.add(answer.questionNumber);
      }

      if (
        answer.questionNumber < 1 ||
        answer.questionNumber > examDefinition.totalQuestions
      ) {
        throw new BadRequestException(
          `Los números de pregunta deben estar entre 1 y ${examDefinition.totalQuestions}.`,
        );
      }

      const allowedOptions = getAllowedOptionsForQuestion(
        examDefinition,
        answer.questionNumber,
      );

      if (
        answer.markedOption !== undefined &&
        !allowedOptions.includes(answer.markedOption)
      ) {
        throw new BadRequestException(
          `La pregunta ${answer.questionNumber} tiene una opción no válida para este bloque (${allowedOptions.join(', ')}).`,
        );
      }

      const status =
        answer.status ??
        (answer.markedOption !== undefined
          ? ScanAnswerStatus.DETECTED
          : ScanAnswerStatus.BLANK);

      const markedOption = answer.markedOption ?? null;

      if (status === ScanAnswerStatus.DETECTED && markedOption === null) {
        throw new BadRequestException(
          `La pregunta ${answer.questionNumber} necesita una opción marcada.`,
        );
      }

      if (status !== ScanAnswerStatus.DETECTED && markedOption !== null) {
        throw new BadRequestException(
          `La pregunta ${answer.questionNumber} solo puede incluir una opción marcada cuando corresponde a una respuesta detectada.`,
        );
      }

      return {
        questionNumber: answer.questionNumber,
        markedOption,
        status,
        confidence: answer.confidence ?? null,
      };
    });

    if (duplicateQuestions.size > 0) {
      throw new BadRequestException(
        `Hay preguntas repetidas en la revisión: ${Array.from(
          duplicateQuestions,
        )
          .sort((left, right) => left - right)
          .join(', ')}.`,
      );
    }

    return normalizedAnswers.sort(
      (left, right) => left.questionNumber - right.questionNumber,
    );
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

  private calculateGrade(
    answerKeyEntries: ExamAnswerKeyEntryItem[],
    answers: NormalizedReviewAnswer[],
  ): GradeCalculationResult {
    const answerMap = new Map(
      answers.map((answer) => [answer.questionNumber, answer]),
    );

    let score = 0;
    let maxScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let blankCount = 0;

    const finalAnswers = answerKeyEntries
      .slice()
      .sort((left, right) => left.questionNumber - right.questionNumber)
      .map((answerKeyEntry) => {
        const answer = answerMap.get(answerKeyEntry.questionNumber);

        if (!answer) {
          throw new InternalServerErrorException(
            `Falta la respuesta de la pregunta ${answerKeyEntry.questionNumber}.`,
          );
        }

        maxScore += answerKeyEntry.scoreWeight;

        const isDetected =
          answer.status === ScanAnswerStatus.DETECTED &&
          answer.markedOption !== null;
        const isCorrect =
          isDetected && answer.markedOption === answerKeyEntry.correctOption;
        const scoreAwarded = isCorrect ? answerKeyEntry.scoreWeight : 0;

        if (isCorrect) {
          correctCount += 1;
          score += scoreAwarded;
        } else if (isDetected) {
          incorrectCount += 1;
        } else {
          blankCount += 1;
        }

        return {
          questionNumber: answer.questionNumber,
          markedOption: answer.markedOption,
          status: answer.status,
          correctOption: answerKeyEntry.correctOption,
          scoreWeight: Number(answerKeyEntry.scoreWeight),
          isCorrect,
          scoreAwarded,
        };
      });

    return {
      score: Number(score.toFixed(2)),
      maxScore: Number(maxScore.toFixed(2)),
      correctCount,
      incorrectCount,
      blankCount,
      finalAnswers,
    };
  }

  private async persistUploadedFile(
    scanId: string,
    uploadedFile: Pick<UploadedScanFile, 'buffer' | 'originalname'>,
  ): Promise<string> {
    const storageProvider =
      this.configService.get<string>('storage.provider') ?? 'local';

    if (storageProvider !== 'local') {
      throw new InternalServerErrorException(
        `El almacenamiento configurado no está disponible en este entorno.`,
      );
    }

    const localBasePath =
      this.configService.get<string>('storage.localBasePath') ?? 'uploads';
    const uploadsDirectory = resolve(process.cwd(), localBasePath, 'scans');
    await mkdir(uploadsDirectory, { recursive: true });

    const fileExtension = extname(uploadedFile.originalname) || '.jpg';
    const fileName = `${scanId}${fileExtension.toLowerCase()}`;
    const absolutePath = resolve(uploadsDirectory, fileName);

    await writeFile(absolutePath, uploadedFile.buffer);

    return `${localBasePath.replace(/\/+$/g, '')}/scans/${fileName}`;
  }

  private buildUniquePrintCode(
    examId: string,
    student: {
      id: string;
      studentCode: string;
    },
  ): string {
    return `EVL-${examId.toUpperCase()}-${student.studentCode.toUpperCase()}-${student.id.toUpperCase()}`;
  }

  private buildQuestionReviewActions(input: {
    examSheetId: string;
    performedByUserId: string;
    gradeId: string | null;
    scanId: string;
    previousAnswers: PreviousScanAnswerSnapshot[];
    nextAnswers: NormalizedReviewAnswer[];
  }): Prisma.ReviewActionCreateManyInput[] {
    const previousAnswerMap = new Map(
      input.previousAnswers.map((answer) => [answer.questionNumber, answer]),
    );

    return input.nextAnswers.flatMap((answer) => {
      const previousAnswer = previousAnswerMap.get(answer.questionNumber);

      if (
        previousAnswer &&
        previousAnswer.markedOption === answer.markedOption &&
        previousAnswer.status === answer.status &&
        previousAnswer.confidence === answer.confidence
      ) {
        return [];
      }

      return [
        {
          examSheetId: input.examSheetId,
          performedByUserId: input.performedByUserId,
          gradeId: input.gradeId,
          scanId: input.scanId,
          questionNumber: answer.questionNumber,
          actionType: ReviewActionType.ANSWER_OVERRIDE,
          notes: null,
          previousValue: previousAnswer
            ? ({
                questionNumber: previousAnswer.questionNumber,
                markedOption: previousAnswer.markedOption,
                status: previousAnswer.status,
                confidence: previousAnswer.confidence,
              } as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          newValue: {
            questionNumber: answer.questionNumber,
            markedOption: answer.markedOption,
            status: answer.status,
            confidence: answer.confidence,
          } as unknown as Prisma.InputJsonValue,
        },
      ];
    });
  }

  private toScanListItem(scan: ScanListRecord): ScanListItem {
    return {
      id: scan.id,
      examId: scan.examId,
      examSheetId: scan.examSheetId ?? null,
      clientScanId: scan.clientScanId ?? null,
      status: scan.status,
      imageUrl: scan.imageUrl ?? null,
      fileName: scan.originalFileName ?? null,
      mimeType: scan.originalMimeType ?? null,
      fileSizeBytes: scan.fileSizeBytes ?? null,
      deviceInfo: scan.deviceInfo ?? null,
      scannedAt: scan.scannedAt?.toISOString() ?? null,
      scannedBy: scan.scannedByUser
        ? {
            id: scan.scannedByUser.id,
            fullName: scan.scannedByUser.fullName,
            email: scan.scannedByUser.email,
          }
        : null,
      examSheet: scan.examSheet
        ? {
            id: scan.examSheet.id,
            uniquePrintCode: scan.examSheet.uniquePrintCode,
            status: scan.examSheet.status,
            student: {
              id: scan.examSheet.student.id,
              studentCode: scan.examSheet.student.studentCode,
              firstName: scan.examSheet.student.firstName,
              lastName: scan.examSheet.student.lastName ?? null,
            },
          }
        : null,
      exam: {
        id: scan.exam.id,
        title: scan.exam.title,
        status: scan.exam.status,
        course: {
          id: scan.exam.course.id,
          name: scan.exam.course.name,
          code: scan.exam.course.code,
        },
      },
      createdAt: scan.createdAt.toISOString(),
      updatedAt: scan.updatedAt.toISOString(),
    };
  }

  private toScanDetailItem(scan: ScanDetailRecord): ScanDetailItem {
    const baseItem: ScanListItem = this.toScanListItem(scan);

    return {
      ...baseItem,
      exam: {
        ...baseItem.exam,
        type: scan.exam.type,
        templateType: scan.exam.templateType,
        totalQuestions: scan.exam.questionCount,
        optionsCount: scan.exam.optionCount,
        sessionConfig: scan.exam.sessionConfig,
      },
      answers: scan.scanAnswers.map((answer) => ({
        questionNumber: answer.questionNumber,
        markedOption: answer.markedOption ?? null,
        status: answer.status,
        confidence: answer.confidence ?? null,
      })),
      grade: this.toScanGradeItem(scan.examSheet?.grade ?? null),
    };
  }

  private toScanGradeItem(grade: ScanGradeRecord | null): ScanGradeItem | null {
    if (!grade) {
      return null;
    }

    return {
      id: grade.id,
      basedOnScanId: grade.basedOnScanId ?? null,
      score: grade.score.toString(),
      maxScore: grade.maxScore.toString(),
      correctCount: grade.correctCount,
      incorrectCount: grade.incorrectCount,
      blankCount: grade.blankCount,
      requiresReview: grade.requiresReview,
      isFinal: grade.isFinal,
      gradedAt: grade.gradedAt.toISOString(),
      reviewedAt: grade.reviewedAt?.toISOString() ?? null,
      updatedAt: grade.updatedAt.toISOString(),
    };
  }

  private buildScanSocketPayload(scan: ScanDetailRecord): {
    id: string;
    examId: string;
    examSheetId: string | null;
    status: string;
    scannedAt: string | null;
  } {
    return {
      id: scan.id,
      examId: scan.examId,
      examSheetId: scan.examSheetId ?? null,
      status: scan.status,
      scannedAt: scan.scannedAt?.toISOString() ?? null,
    };
  }

  private buildGradeSocketPayload(scan: ScanDetailRecord): {
    id: string;
    examId: string;
    examSheetId: string;
    score: string;
    maxScore: string;
    percentage: number;
    reviewedAt: string | null;
  } {
    if (!scan.examSheet?.grade) {
      throw new InternalServerErrorException(
        'No se puede notificar un resultado para una captura sin calificación.',
      );
    }

    const score = Number(scan.examSheet.grade.score.toString());
    const maxScore = Number(scan.examSheet.grade.maxScore.toString());

    return {
      id: scan.examSheet.grade.id,
      examId: scan.examId,
      examSheetId: scan.examSheet.id,
      score: scan.examSheet.grade.score.toString(),
      maxScore: scan.examSheet.grade.maxScore.toString(),
      percentage:
        maxScore > 0 ? Number(((score / maxScore) * 100).toFixed(2)) : 0,
      reviewedAt: scan.examSheet.grade.reviewedAt?.toISOString() ?? null,
    };
  }
}

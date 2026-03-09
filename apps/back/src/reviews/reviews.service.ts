import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { ReviewHistoryResponse } from './reviews.types';
import { reviewHistoryArgs, type ReviewHistoryRecord } from './reviews.types';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByScan(
    organizationId: string,
    scanId: string,
  ): Promise<ReviewHistoryResponse> {
    const scan = await this.prisma.scan.findFirst({
      where: {
        id: scanId,
        exam: {
          organizationId,
        },
      },
      select: {
        id: true,
      },
    });

    if (!scan) {
      throw new NotFoundException('No encontramos la captura solicitada.');
    }

    const actions = await this.prisma.reviewAction.findMany({
      where: {
        scanId,
      },
      include: reviewHistoryArgs.include,
      orderBy: [{ createdAt: 'desc' }, { questionNumber: 'asc' }],
    });

    return {
      message: 'Historial cargado correctamente.',
      data: actions.map((action) => this.toReviewHistoryItem(action)),
      meta: {
        total: actions.length,
      },
    };
  }

  private toReviewHistoryItem(action: ReviewHistoryRecord) {
    return {
      id: action.id,
      scanId: action.scanId ?? null,
      gradeId: action.gradeId ?? null,
      questionNumber: action.questionNumber ?? null,
      actionType: action.actionType,
      notes: action.notes ?? null,
      previousValue: action.previousValue,
      newValue: action.newValue,
      createdAt: action.createdAt.toISOString(),
      performedBy: {
        id: action.performedByUser.id,
        fullName: action.performedByUser.fullName,
        email: action.performedByUser.email,
      },
    };
  }
}

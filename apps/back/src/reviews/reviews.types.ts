import { Prisma, type ReviewActionType } from '@prisma/client';

export const reviewHistoryArgs =
  Prisma.validator<Prisma.ReviewActionDefaultArgs>()({
    include: {
      performedByUser: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  });

export type ReviewHistoryRecord = Prisma.ReviewActionGetPayload<
  typeof reviewHistoryArgs
>;

export interface ReviewHistoryActorItem {
  id: string;
  fullName: string;
  email: string;
}

export interface ReviewHistoryItem {
  id: string;
  scanId: string | null;
  gradeId: string | null;
  questionNumber: number | null;
  actionType: ReviewActionType;
  notes: string | null;
  previousValue: Prisma.JsonValue | null;
  newValue: Prisma.JsonValue | null;
  createdAt: string;
  performedBy: ReviewHistoryActorItem;
}

export interface ReviewHistoryResponse {
  message: string;
  data: ReviewHistoryItem[];
  meta: {
    total: number;
  };
}

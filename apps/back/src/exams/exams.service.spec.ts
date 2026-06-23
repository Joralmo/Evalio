import { BadRequestException } from '@nestjs/common';
import {
  AnswerOption,
  ExamStatus,
  ExamTemplateType,
  ExamType,
  Prisma,
} from '@prisma/client';
import type { CreateExamDto } from './dto/create-exam.dto';
import type { UpsertExamAnswerKeyDto } from './dto/upsert-exam-answer-key.dto';
import { ExamsService } from './exams.service';

describe('ExamsService', () => {
  const baseExamRecord = {
    id: 'exam-1',
    organizationId: 'org-1',
    courseId: 'course-1',
    createdByUserId: 'user-1',
    title: 'Simulacro ICFES',
    type: ExamType.SIMULACRO_ICFES,
    templateType: ExamTemplateType.SIMULACRO_ICFES_V1,
    questionCount: 12,
    optionCount: 8,
    sessionConfig: {
      version: 1,
      totalQuestions: 12,
      maxOptionsCount: 8,
      sessions: [
        {
          sessionNumber: 1,
          name: 'Sesión 1',
          sections: [
            {
              sectionCode: 'S1_SEC_01',
              subjectCode: 'SOCIALES',
              name: 'Sociales',
              questionCount: 6,
              questionStart: 1,
              questionEnd: 6,
              displayQuestionStart: 1,
              displayQuestionEnd: 6,
              optionLabels: ['A', 'B', 'C', 'D'],
              optionsCount: 4,
            },
          ],
          questionCount: 6,
          questionStart: 1,
          questionEnd: 6,
          displayQuestionStart: 1,
          displayQuestionEnd: 6,
        },
        {
          sessionNumber: 2,
          name: 'Sesión 2',
          sections: [
            {
              sectionCode: 'S2_SEC_01',
              subjectCode: 'INGLES',
              name: 'Inglés',
              questionCount: 6,
              questionStart: 7,
              questionEnd: 12,
              displayQuestionStart: 1,
              displayQuestionEnd: 6,
              optionLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
              optionsCount: 8,
            },
          ],
          questionCount: 6,
          questionStart: 7,
          questionEnd: 12,
          displayQuestionStart: 1,
          displayQuestionEnd: 6,
        },
      ],
      subjects: [
        {
          subjectCode: 'INGLES',
          name: 'Inglés',
          totalQuestions: 6,
          sessionNumbers: [2],
          maxOptionsCount: 8,
        },
        {
          subjectCode: 'SOCIALES',
          name: 'Sociales',
          totalQuestions: 6,
          sessionNumbers: [1],
          maxOptionsCount: 4,
        },
      ],
    },
    status: ExamStatus.DRAFT,
    publishedAt: null,
    createdAt: new Date('2026-03-11T12:00:00.000Z'),
    updatedAt: new Date('2026-03-11T12:00:00.000Z'),
    course: {
      id: 'course-1',
      name: 'Curso',
      code: 'CUR-1',
    },
    createdByUser: {
      id: 'user-1',
      fullName: 'Docente',
      email: 'docente@example.com',
    },
  };

  function createPrismaMock() {
    const courseFindFirst = jest.fn();
    const examCreate = jest.fn();
    const txExamFindFirst = jest.fn();
    const txAnswerKeyUpsert = jest.fn();
    const prismaMock = {
      course: {
        findFirst: courseFindFirst,
      },
      exam: {
        create: examCreate,
      },
      examAnswerKey: {},
      $transaction: jest.fn(
        async (
          callback: (tx: {
            exam: { findFirst: typeof txExamFindFirst };
            examAnswerKey: { upsert: typeof txAnswerKeyUpsert };
          }) => Promise<unknown>,
        ) =>
          callback({
            exam: {
              findFirst: txExamFindFirst,
            },
            examAnswerKey: {
              upsert: txAnswerKeyUpsert,
            },
          }),
      ),
    };

    return {
      prismaMock,
      courseFindFirst,
      examCreate,
      txExamFindFirst,
      txAnswerKeyUpsert,
    };
  }

  it('creates standard exams without changing the current flow', async () => {
    const { prismaMock, courseFindFirst, examCreate } = createPrismaMock();
    const service = new ExamsService(prismaMock as never);
    const dto: CreateExamDto = {
      title: 'Parcial',
      totalQuestions: 20,
      optionsCount: 4,
      status: ExamStatus.DRAFT,
      courseId: 'course-1',
    };

    courseFindFirst.mockResolvedValue({
      id: 'course-1',
      organizationId: 'org-1',
    });
    examCreate.mockResolvedValue({
      ...baseExamRecord,
      title: 'Parcial',
      type: ExamType.STANDARD,
      templateType: ExamTemplateType.STANDARD_V1,
      questionCount: 20,
      optionCount: 4,
      sessionConfig: null,
    });

    const response = await service.create('org-1', 'user-1', dto);
    const createCall = examCreate.mock.calls[0] as [
      {
        data: {
          type: ExamType;
          templateType: ExamTemplateType;
          questionCount: number;
          optionCount: number;
          sessionConfig: typeof Prisma.DbNull;
        };
      },
    ];
    const createArgs = createCall[0];

    expect(createArgs.data.type).toBe(ExamType.STANDARD);
    expect(createArgs.data.templateType).toBe(ExamTemplateType.STANDARD_V1);
    expect(createArgs.data.questionCount).toBe(20);
    expect(createArgs.data.optionCount).toBe(4);
    expect(createArgs.data.sessionConfig).toBe(Prisma.DbNull);
    expect(response.data.type).toBe(ExamType.STANDARD);
    expect(response.data.sessionConfig).toBeNull();
  });

  it('creates simulacros with derived counts and normalized session config', async () => {
    const { prismaMock, courseFindFirst, examCreate } = createPrismaMock();
    const service = new ExamsService(prismaMock as never);
    const dto: CreateExamDto = {
      title: 'Simulacro ICFES',
      type: ExamType.SIMULACRO_ICFES,
      status: ExamStatus.DRAFT,
      courseId: 'course-1',
      sessionConfig: {
        sessions: [
          {
            sessionNumber: 1,
            sections: [
              {
                subjectCode: 'sociales',
                name: 'Sociales',
                questionCount: 6,
                optionLabels: [
                  AnswerOption.A,
                  AnswerOption.B,
                  AnswerOption.C,
                  AnswerOption.D,
                ],
              },
            ],
          },
          {
            sessionNumber: 2,
            sections: [
              {
                subjectCode: 'ingles',
                name: 'Inglés',
                questionCount: 6,
                optionLabels: [
                  AnswerOption.A,
                  AnswerOption.B,
                  AnswerOption.C,
                  AnswerOption.D,
                  AnswerOption.E,
                  AnswerOption.F,
                  AnswerOption.G,
                  AnswerOption.H,
                ],
              },
            ],
          },
        ],
      },
    };

    courseFindFirst.mockResolvedValue({
      id: 'course-1',
      organizationId: 'org-1',
    });
    examCreate.mockResolvedValue(baseExamRecord);

    const response = await service.create('org-1', 'user-1', dto);
    const createCall = examCreate.mock.calls[0] as [
      {
        data: {
          type: ExamType;
          templateType: ExamTemplateType;
          questionCount: number;
          optionCount: number;
        };
      },
    ];
    const createArgs = createCall[0];

    expect(createArgs.data.type).toBe(ExamType.SIMULACRO_ICFES);
    expect(createArgs.data.templateType).toBe(
      ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
    );
    expect(createArgs.data.questionCount).toBe(12);
    expect(createArgs.data.optionCount).toBe(8);
    expect(response.data.totalQuestions).toBe(12);
    expect(response.data.optionsCount).toBe(8);
    expect(
      response.data.sessionConfig?.sessions[1]?.sections[0]?.subjectCode,
    ).toBe('INGLES');
  });

  it('rejects answer keys that use an option forbidden by the section', async () => {
    const { prismaMock, txExamFindFirst, txAnswerKeyUpsert } =
      createPrismaMock();
    const service = new ExamsService(prismaMock as never);
    const dto: UpsertExamAnswerKeyDto = {
      answers: [
        { questionNumber: 1, correctOption: AnswerOption.A, scoreWeight: 1 },
        { questionNumber: 2, correctOption: AnswerOption.B, scoreWeight: 1 },
        { questionNumber: 3, correctOption: AnswerOption.C, scoreWeight: 1 },
        { questionNumber: 4, correctOption: AnswerOption.D, scoreWeight: 1 },
        { questionNumber: 5, correctOption: AnswerOption.A, scoreWeight: 1 },
        { questionNumber: 6, correctOption: AnswerOption.H, scoreWeight: 1 },
        { questionNumber: 7, correctOption: AnswerOption.H, scoreWeight: 1 },
        { questionNumber: 8, correctOption: AnswerOption.G, scoreWeight: 1 },
        { questionNumber: 9, correctOption: AnswerOption.F, scoreWeight: 1 },
        { questionNumber: 10, correctOption: AnswerOption.E, scoreWeight: 1 },
        { questionNumber: 11, correctOption: AnswerOption.D, scoreWeight: 1 },
        { questionNumber: 12, correctOption: AnswerOption.H, scoreWeight: 1 },
      ],
    };

    txExamFindFirst.mockResolvedValue({
      id: baseExamRecord.id,
      type: baseExamRecord.type,
      templateType: baseExamRecord.templateType,
      questionCount: baseExamRecord.questionCount,
      optionCount: baseExamRecord.optionCount,
      sessionConfig: baseExamRecord.sessionConfig,
    });
    txAnswerKeyUpsert.mockResolvedValue({
      id: 'answer-key-1',
      examId: baseExamRecord.id,
      version: 1,
      answers: [],
      createdAt: new Date('2026-03-11T12:00:00.000Z'),
      updatedAt: new Date('2026-03-11T12:00:00.000Z'),
    });

    await expect(
      service.upsertAnswerKey('org-1', baseExamRecord.id, dto),
    ).rejects.toThrow(BadRequestException);
    expect(txAnswerKeyUpsert).not.toHaveBeenCalled();
  });
});

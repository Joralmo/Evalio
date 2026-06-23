import { AnswerOption, ExamTemplateType, ExamType } from '@prisma/client';
import { buildExamAnswerKeyBreakdown } from './exam-answer-key-breakdown';
import type { NormalizedExamDefinition } from './exam-configuration';

describe('buildExamAnswerKeyBreakdown', () => {
  it('groups a simulacro answer key by session and subject, and prepares the estimated global blueprint', () => {
    const examDefinition: NormalizedExamDefinition = {
      type: ExamType.SIMULACRO_ICFES,
      templateType: ExamTemplateType.SIMULACRO_ICFES_V1,
      totalQuestions: 10,
      optionsCount: 8,
      sessionConfig: {
        version: 1,
        totalQuestions: 10,
        maxOptionsCount: 8,
        sessions: [
          {
            sessionNumber: 1,
            name: 'Primera sesión',
            questionCount: 6,
            questionStart: 1,
            questionEnd: 6,
            displayQuestionStart: 1,
            displayQuestionEnd: 6,
            sections: [
              {
                sectionCode: 'S1_SEC_01',
                subjectCode: 'LECTURA_CRITICA',
                name: 'Lectura crítica',
                questionCount: 3,
                questionStart: 1,
                questionEnd: 3,
                displayQuestionStart: 1,
                displayQuestionEnd: 3,
                optionLabels: [
                  AnswerOption.A,
                  AnswerOption.B,
                  AnswerOption.C,
                  AnswerOption.D,
                ],
                optionsCount: 4,
              },
              {
                sectionCode: 'S1_SEC_02',
                subjectCode: 'INGLES',
                name: 'Inglés',
                questionCount: 3,
                questionStart: 4,
                questionEnd: 6,
                displayQuestionStart: 4,
                displayQuestionEnd: 6,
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
                optionsCount: 8,
              },
            ],
          },
          {
            sessionNumber: 2,
            name: 'Segunda sesión',
            questionCount: 4,
            questionStart: 7,
            questionEnd: 10,
            displayQuestionStart: 1,
            displayQuestionEnd: 4,
            sections: [
              {
                sectionCode: 'S2_SEC_01',
                subjectCode: 'MATEMATICAS',
                name: 'Matemáticas',
                questionCount: 4,
                questionStart: 7,
                questionEnd: 10,
                displayQuestionStart: 1,
                displayQuestionEnd: 4,
                optionLabels: [
                  AnswerOption.A,
                  AnswerOption.B,
                  AnswerOption.C,
                  AnswerOption.D,
                ],
                optionsCount: 4,
              },
            ],
          },
        ],
        subjects: [
          {
            subjectCode: 'INGLES',
            name: 'Inglés',
            totalQuestions: 3,
            sessionNumbers: [1],
            maxOptionsCount: 8,
          },
          {
            subjectCode: 'LECTURA_CRITICA',
            name: 'Lectura crítica',
            totalQuestions: 3,
            sessionNumbers: [1],
            maxOptionsCount: 4,
          },
          {
            subjectCode: 'MATEMATICAS',
            name: 'Matemáticas',
            totalQuestions: 4,
            sessionNumbers: [2],
            maxOptionsCount: 4,
          },
        ],
      },
    };

    const breakdown = buildExamAnswerKeyBreakdown(examDefinition, [
      { questionNumber: 1, correctOption: AnswerOption.A, scoreWeight: 1 },
      { questionNumber: 2, correctOption: AnswerOption.B, scoreWeight: 1 },
      { questionNumber: 3, correctOption: AnswerOption.C, scoreWeight: 1 },
      { questionNumber: 4, correctOption: AnswerOption.A, scoreWeight: 2 },
      { questionNumber: 5, correctOption: AnswerOption.E, scoreWeight: 2 },
      { questionNumber: 6, correctOption: AnswerOption.H, scoreWeight: 2 },
      { questionNumber: 7, correctOption: AnswerOption.A, scoreWeight: 1.5 },
      { questionNumber: 8, correctOption: AnswerOption.B, scoreWeight: 1.5 },
      { questionNumber: 9, correctOption: AnswerOption.C, scoreWeight: 1.5 },
      { questionNumber: 10, correctOption: AnswerOption.D, scoreWeight: 1.5 },
    ]);

    expect(breakdown).not.toBeNull();
    expect(breakdown?.totalWeight).toBe(15);
    expect(breakdown?.sessions[0]).toMatchObject({
      sessionNumber: 1,
      totalWeight: 9,
    });
    expect(breakdown?.sessions[0]?.sections[1]).toMatchObject({
      subjectCode: 'INGLES',
      totalWeight: 6,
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
    });
    expect(breakdown?.subjects).toEqual([
      {
        subjectCode: 'INGLES',
        name: 'Inglés',
        questionCount: 3,
        totalWeight: 6,
        sessionNumbers: [1],
        icfesComponentWeight: 1,
        includedInEstimatedGlobal: true,
      },
      {
        subjectCode: 'LECTURA_CRITICA',
        name: 'Lectura crítica',
        questionCount: 3,
        totalWeight: 3,
        sessionNumbers: [1],
        icfesComponentWeight: 3,
        includedInEstimatedGlobal: true,
      },
      {
        subjectCode: 'MATEMATICAS',
        name: 'Matemáticas',
        questionCount: 4,
        totalWeight: 6,
        sessionNumbers: [2],
        icfesComponentWeight: 3,
        includedInEstimatedGlobal: true,
      },
    ]);
    expect(breakdown?.estimatedGlobal.availableSubjectCodes).toEqual([
      'INGLES',
      'LECTURA_CRITICA',
      'MATEMATICAS',
    ]);
    expect(breakdown?.estimatedGlobal.missingSubjectCodes).toEqual([
      'CIENCIAS_NATURALES',
      'SOCIALES_CIUDADANAS',
    ]);
    expect(breakdown?.estimatedGlobal.ready).toBe(false);
  });

  it('returns null for standard exams', () => {
    const breakdown = buildExamAnswerKeyBreakdown(
      {
        type: ExamType.STANDARD,
        templateType: ExamTemplateType.STANDARD_V1,
        totalQuestions: 20,
        optionsCount: 4,
        sessionConfig: null,
      },
      [{ questionNumber: 1, correctOption: AnswerOption.A, scoreWeight: 1 }],
    );

    expect(breakdown).toBeNull();
  });
});

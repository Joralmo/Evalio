import { BadRequestException } from '@nestjs/common';
import { AnswerOption, ExamTemplateType, ExamType } from '@prisma/client';
import {
  getAllowedOptionsForQuestion,
  normalizeExamDefinition,
  normalizeSubjectCode,
} from './exam-configuration';

describe('exam-configuration', () => {
  it('keeps standard exams compatible with the current contract', () => {
    const definition = normalizeExamDefinition({
      totalQuestions: 20,
      optionsCount: 4,
    });

    expect(definition).toEqual({
      type: ExamType.STANDARD,
      templateType: ExamTemplateType.STANDARD_V1,
      totalQuestions: 20,
      optionsCount: 4,
      sessionConfig: null,
    });
  });

  it('normalizes simulacro sessions, sections and derived counts', () => {
    const definition = normalizeExamDefinition({
      type: ExamType.SIMULACRO_ICFES,
      sessionConfig: {
        sessions: [
          {
            sessionNumber: 1,
            sections: [
              {
                subjectCode: 'sociales y ciudadanas',
                name: 'Sociales y ciudadanas',
                questionCount: 25,
                optionLabels: [
                  AnswerOption.A,
                  AnswerOption.B,
                  AnswerOption.C,
                  AnswerOption.D,
                ],
              },
              {
                subjectCode: 'ingles',
                name: 'Inglés',
                questionCount: 5,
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
          {
            sessionNumber: 2,
            name: 'Segunda sesión',
            sections: [
              {
                subjectCode: 'matematicas',
                name: 'Matemáticas',
                questionCount: 12,
                optionLabels: [AnswerOption.A, AnswerOption.B, AnswerOption.C],
              },
            ],
          },
        ],
      },
    });

    expect(definition.type).toBe(ExamType.SIMULACRO_ICFES);
    expect(definition.templateType).toBe(
      ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
    );
    expect(definition.totalQuestions).toBe(42);
    expect(definition.optionsCount).toBe(8);
    expect(definition.sessionConfig?.sessions).toHaveLength(2);
    expect(definition.sessionConfig?.sessions[0]?.questionStart).toBe(1);
    expect(definition.sessionConfig?.sessions[0]?.questionEnd).toBe(30);
    expect(definition.sessionConfig?.sessions[0]?.sections[1]).toMatchObject({
      sectionCode: 'S1_SEC_02',
      subjectCode: 'INGLES',
      questionStart: 26,
      questionEnd: 30,
      displayQuestionStart: 26,
      displayQuestionEnd: 30,
      optionsCount: 8,
    });
    expect(definition.sessionConfig?.sessions[1]?.sections[0]).toMatchObject({
      subjectCode: 'MATEMATICAS',
      questionStart: 31,
      questionEnd: 42,
      displayQuestionStart: 1,
      displayQuestionEnd: 12,
      optionsCount: 3,
    });
    expect(definition.sessionConfig?.subjects).toEqual([
      {
        subjectCode: 'INGLES',
        name: 'Inglés',
        totalQuestions: 5,
        sessionNumbers: [1],
        maxOptionsCount: 8,
      },
      {
        subjectCode: 'MATEMATICAS',
        name: 'Matemáticas',
        totalQuestions: 12,
        sessionNumbers: [2],
        maxOptionsCount: 3,
      },
      {
        subjectCode: 'SOCIALES_Y_CIUDADANAS',
        name: 'Sociales y ciudadanas',
        totalQuestions: 25,
        sessionNumbers: [1],
        maxOptionsCount: 4,
      },
    ]);
  });

  it('rejects simulacro sections with non-contiguous option labels', () => {
    expect(() =>
      normalizeExamDefinition({
        type: ExamType.SIMULACRO_ICFES,
        sessionConfig: {
          sessions: [
            {
              sessionNumber: 1,
              sections: [
                {
                  subjectCode: 'ingles',
                  name: 'Inglés',
                  questionCount: 10,
                  optionLabels: [
                    AnswerOption.A,
                    AnswerOption.B,
                    AnswerOption.D,
                  ],
                },
              ],
            },
            {
              sessionNumber: 2,
              sections: [
                {
                  subjectCode: 'lectura_critica',
                  name: 'Lectura crítica',
                  questionCount: 10,
                  optionLabels: [
                    AnswerOption.A,
                    AnswerOption.B,
                    AnswerOption.C,
                    AnswerOption.D,
                  ],
                },
              ],
            },
          ],
        },
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects inconsistent derived totals for simulacros', () => {
    expect(() =>
      normalizeExamDefinition({
        type: ExamType.SIMULACRO_ICFES,
        totalQuestions: 99,
        sessionConfig: {
          sessions: [
            {
              sessionNumber: 1,
              sections: [
                {
                  subjectCode: 'sociales',
                  name: 'Sociales',
                  questionCount: 10,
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
                  subjectCode: 'matematicas',
                  name: 'Matemáticas',
                  questionCount: 8,
                  optionLabels: [
                    AnswerOption.A,
                    AnswerOption.B,
                    AnswerOption.C,
                  ],
                },
              ],
            },
          ],
        },
      }),
    ).toThrow('la suma de las sesiones');
  });

  it('keeps the block template available for simulacros when explicitly requested', () => {
    const definition = normalizeExamDefinition({
      type: ExamType.SIMULACRO_ICFES,
      templateType: ExamTemplateType.SIMULACRO_ICFES_V1,
      sessionConfig: {
        sessions: [
          {
            sessionNumber: 1,
            sections: [
              {
                subjectCode: 'sociales',
                name: 'Sociales',
                questionCount: 20,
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
                subjectCode: 'lectura',
                name: 'Lectura',
                questionCount: 20,
                optionLabels: [
                  AnswerOption.A,
                  AnswerOption.B,
                  AnswerOption.C,
                  AnswerOption.D,
                ],
              },
            ],
          },
        ],
      },
    });

    expect(definition.templateType).toBe(ExamTemplateType.SIMULACRO_ICFES_V1);
  });

  it('rejects the vertical template when the layout cannot fit safely on one page', () => {
    expect(() =>
      normalizeExamDefinition({
        type: ExamType.SIMULACRO_ICFES,
        templateType: ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
        sessionConfig: {
          sessions: [
            {
              sessionNumber: 1,
              sections: [
                {
                  subjectCode: 'ingles',
                  name: 'Inglés',
                  questionCount: 180,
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
            {
              sessionNumber: 2,
              sections: [
                {
                  subjectCode: 'ingles_2',
                  name: 'Inglés 2',
                  questionCount: 180,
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
      }),
    ).toThrow('Formato por bloques');
  });

  it('resolves allowed options per question for simulacros', () => {
    const definition = normalizeExamDefinition({
      type: ExamType.SIMULACRO_ICFES,
      sessionConfig: {
        sessions: [
          {
            sessionNumber: 1,
            sections: [
              {
                subjectCode: 'sociales',
                name: 'Sociales',
                questionCount: 2,
                optionLabels: [
                  AnswerOption.A,
                  AnswerOption.B,
                  AnswerOption.C,
                  AnswerOption.D,
                ],
              },
              {
                subjectCode: 'ingles',
                name: 'Inglés',
                questionCount: 2,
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
          {
            sessionNumber: 2,
            sections: [
              {
                subjectCode: 'matematicas',
                name: 'Matemáticas',
                questionCount: 2,
                optionLabels: [AnswerOption.A, AnswerOption.B, AnswerOption.C],
              },
            ],
          },
        ],
      },
    });

    expect(getAllowedOptionsForQuestion(definition, 1)).toEqual([
      AnswerOption.A,
      AnswerOption.B,
      AnswerOption.C,
      AnswerOption.D,
    ]);
    expect(getAllowedOptionsForQuestion(definition, 3)).toEqual([
      AnswerOption.A,
      AnswerOption.B,
      AnswerOption.C,
      AnswerOption.D,
      AnswerOption.E,
      AnswerOption.F,
      AnswerOption.G,
      AnswerOption.H,
    ]);
    expect(getAllowedOptionsForQuestion(definition, 5)).toEqual([
      AnswerOption.A,
      AnswerOption.B,
      AnswerOption.C,
    ]);
  });

  it('normalizes subject codes into a stable aggregation key', () => {
    expect(normalizeSubjectCode('Lectura crítica')).toBe('LECTURA_CRITICA');
  });
});

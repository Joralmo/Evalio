import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AnswerOption, ExamStatus, ExamType } from '@prisma/client';
import { CreateExamDto } from './create-exam.dto';

describe('CreateExamDto', () => {
  it('accepts a simulacro payload with nested sessions and sections', async () => {
    const dto = plainToInstance(CreateExamDto, {
      title: 'Simulacro Saber',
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
                questionCount: 25,
                optionLabels: ['A', 'B', 'C', 'D'],
              },
            ],
          },
          {
            sessionNumber: 2,
            sections: [
              {
                subjectCode: 'matematicas',
                name: 'Matemáticas',
                questionCount: 20,
                optionLabels: ['A', 'B', 'C'],
              },
            ],
          },
        ],
      },
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(dto.sessionConfig?.sessions[0]?.sections[0]?.optionLabels).toEqual([
      AnswerOption.A,
      AnswerOption.B,
      AnswerOption.C,
      AnswerOption.D,
    ]);
  });

  it('rejects optionLabels outside the supported A-H range', async () => {
    const dto = plainToInstance(CreateExamDto, {
      title: 'Simulacro Saber',
      type: ExamType.SIMULACRO_ICFES,
      status: ExamStatus.DRAFT,
      courseId: 'course-1',
      sessionConfig: {
        sessions: [
          {
            sessionNumber: 1,
            sections: [
              {
                subjectCode: 'ingles',
                name: 'Inglés',
                questionCount: 5,
                optionLabels: ['A', 'B', 'I'],
              },
            ],
          },
          {
            sessionNumber: 2,
            sections: [
              {
                subjectCode: 'lectura',
                name: 'Lectura',
                questionCount: 5,
                optionLabels: ['A', 'B', 'C'],
              },
            ],
          },
        ],
      },
    });

    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
  });
});

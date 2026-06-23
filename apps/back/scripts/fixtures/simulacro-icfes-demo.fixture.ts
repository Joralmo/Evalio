import { AnswerOption, ExamTemplateType, ExamType } from '@prisma/client';
import {
  normalizeExamDefinition,
  type ExamSessionConfigInput,
  type NormalizedExamDefinition,
} from '../../src/exams/exam-configuration';

export interface SimulacroDemoStudentBlueprint {
  firstName: string;
  lastName: string;
  scenario: string;
}

export const SIMULACRO_ICFES_DEMO_STUDENTS: readonly SimulacroDemoStudentBlueprint[] =
  [
    { firstName: 'Laura', lastName: 'Gomez', scenario: 'Clave exacta' },
    {
      firstName: 'Mateo',
      lastName: 'Ruiz',
      scenario: 'Sesion 1 exacta, sesion 2 corrida +1',
    },
    {
      firstName: 'Sara',
      lastName: 'Torres',
      scenario: 'Ingles exacto, resto corrido +1',
    },
    {
      firstName: 'Daniel',
      lastName: 'Castro',
      scenario: 'Un blanco por materia',
    },
    {
      firstName: 'Valentina',
      lastName: 'Rios',
      scenario: 'Multiples y blancos para revision manual',
    },
    {
      firstName: 'Nicolas',
      lastName: 'Vega',
      scenario: 'Mixto realista por materias',
    },
  ] as const;

export const SIMULACRO_ICFES_DEMO_SESSION_INPUT: ExamSessionConfigInput = {
  sessions: [
    {
      sessionNumber: 1,
      name: 'Primera sesion',
      sections: [
        buildSectionInput(
          'SOCIALES_CIUDADANAS',
          'Sociales y ciudadanas',
          25,
          4,
        ),
        buildSectionInput('MATEMATICAS', 'Matematicas', 25, 4),
        buildSectionInput('CIENCIAS_NATURALES', 'Ciencias naturales', 25, 4),
        buildSectionInput('INGLES', 'Ingles', 55, 8),
      ],
    },
    {
      sessionNumber: 2,
      name: 'Segunda sesion',
      sections: [
        buildSectionInput('MATEMATICAS', 'Matematicas', 20, 4),
        buildSectionInput('LECTURA_CRITICA', 'Lectura critica', 35, 4),
        buildSectionInput(
          'SOCIALES_CIUDADANAS',
          'Sociales y ciudadanas',
          19,
          4,
        ),
        buildSectionInput('CIENCIAS_NATURALES', 'Ciencias naturales', 19, 4),
      ],
    },
  ],
};

export function buildSimulacroIcfesDemoDefinition(
  templateType: ExamTemplateType = ExamTemplateType.SIMULACRO_ICFES_V2_VERTICAL,
): NormalizedExamDefinition {
  return normalizeExamDefinition({
    type: ExamType.SIMULACRO_ICFES,
    templateType,
    sessionConfig: SIMULACRO_ICFES_DEMO_SESSION_INPUT,
  });
}

function buildSectionInput(
  subjectCode: string,
  name: string,
  questionCount: number,
  optionsCount: number,
) {
  return {
    subjectCode,
    name,
    questionCount,
    optionLabels: buildOptionLabels(optionsCount),
  };
}

function buildOptionLabels(optionsCount: number): AnswerOption[] {
  return [
    AnswerOption.A,
    AnswerOption.B,
    AnswerOption.C,
    AnswerOption.D,
    AnswerOption.E,
    AnswerOption.F,
    AnswerOption.G,
    AnswerOption.H,
  ].slice(0, optionsCount);
}

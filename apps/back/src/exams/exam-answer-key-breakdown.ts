import { ExamType } from '@prisma/client';
import type { NormalizedExamDefinition } from './exam-configuration';
import type {
  ExamAnswerKeyBreakdown,
  ExamAnswerKeyEntryItem,
} from './exams.types';

const ICFES_COMPONENT_WEIGHTS = new Map<string, number>([
  ['LECTURA_CRITICA', 3],
  ['MATEMATICAS', 3],
  ['CIENCIAS_NATURALES', 3],
  ['SOCIALES_CIUDADANAS', 3],
  ['INGLES', 1],
]);

export function buildExamAnswerKeyBreakdown(
  examDefinition: NormalizedExamDefinition,
  answers: ExamAnswerKeyEntryItem[],
): ExamAnswerKeyBreakdown | null {
  if (
    examDefinition.type !== ExamType.SIMULACRO_ICFES ||
    !examDefinition.sessionConfig
  ) {
    return null;
  }

  const answersByQuestionNumber = new Map(
    answers.map((answer) => [answer.questionNumber, answer]),
  );

  const sessionBreakdown = examDefinition.sessionConfig.sessions.map(
    (session) => {
      const sections = session.sections.map((section) => {
        const totalWeight = sumSectionWeights(
          answersByQuestionNumber,
          section.questionStart,
          section.questionEnd,
        );

        return {
          sectionCode: section.sectionCode,
          subjectCode: section.subjectCode,
          name: section.name,
          sessionNumber: session.sessionNumber,
          questionCount: section.questionCount,
          questionStart: section.questionStart,
          questionEnd: section.questionEnd,
          displayQuestionStart: section.displayQuestionStart,
          displayQuestionEnd: section.displayQuestionEnd,
          optionLabels: [...section.optionLabels],
          totalWeight,
        };
      });

      return {
        sessionNumber: session.sessionNumber,
        name: session.name,
        questionCount: session.questionCount,
        totalWeight: sections.reduce(
          (sum, section) => sum + section.totalWeight,
          0,
        ),
        sections,
      };
    },
  );

  const subjectBreakdown = examDefinition.sessionConfig.subjects.map(
    (subject) => {
      const totalWeight = sessionBreakdown.reduce((sum, session) => {
        const matchingSections = session.sections.filter(
          (section) => section.subjectCode === subject.subjectCode,
        );

        return (
          sum +
          matchingSections.reduce(
            (sectionSum, section) => sectionSum + section.totalWeight,
            0,
          )
        );
      }, 0);

      const icfesComponentWeight =
        ICFES_COMPONENT_WEIGHTS.get(subject.subjectCode) ?? null;

      return {
        subjectCode: subject.subjectCode,
        name: subject.name,
        questionCount: subject.totalQuestions,
        totalWeight,
        sessionNumbers: [...subject.sessionNumbers],
        icfesComponentWeight,
        includedInEstimatedGlobal: icfesComponentWeight !== null,
      };
    },
  );

  const requiredSubjectCodes = Array.from(ICFES_COMPONENT_WEIGHTS.keys());
  const availableSubjectCodes = subjectBreakdown
    .filter((subject) => subject.includedInEstimatedGlobal)
    .map((subject) => subject.subjectCode)
    .sort();
  const missingSubjectCodes = requiredSubjectCodes.filter(
    (subjectCode) => !availableSubjectCodes.includes(subjectCode),
  );

  return {
    totalWeight: answers.reduce((sum, answer) => sum + answer.scoreWeight, 0),
    sessions: sessionBreakdown,
    subjects: subjectBreakdown,
    estimatedGlobal: {
      formula: 'PG = ((3*LC + 3*MA + 3*CN + 3*SC + IN) / 13) * 5 (estimado)',
      requiredSubjectCodes,
      availableSubjectCodes,
      missingSubjectCodes,
      ready: missingSubjectCodes.length === 0,
    },
  };
}

function sumSectionWeights(
  answersByQuestionNumber: Map<number, ExamAnswerKeyEntryItem>,
  questionStart: number,
  questionEnd: number,
): number {
  let totalWeight = 0;

  for (
    let questionNumber = questionStart;
    questionNumber <= questionEnd;
    questionNumber += 1
  ) {
    const answer = answersByQuestionNumber.get(questionNumber);
    totalWeight += answer?.scoreWeight ?? 0;
  }

  return Number(totalWeight.toFixed(2));
}

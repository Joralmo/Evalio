export type ExamStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
export type ExamType = "STANDARD" | "SIMULACRO_ICFES";
export type ExamTemplateType =
  | "STANDARD_V1"
  | "SIMULACRO_ICFES_V1"
  | "SIMULACRO_ICFES_V2_VERTICAL";
export type SimulacroExamTemplateType =
  | "SIMULACRO_ICFES_V1"
  | "SIMULACRO_ICFES_V2_VERTICAL";
export type AnswerOption = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
export type SimulacroOptionPreset =
  | "A-C"
  | "A-D"
  | "A-E"
  | "A-F"
  | "A-G"
  | "A-H";

export interface ExamCourseItem {
  id: string;
  name: string;
  code: string;
}

export interface ExamCreatedByItem {
  id: string;
  fullName: string;
  email: string;
}

export interface ExamSessionSectionItem {
  sectionCode: string;
  subjectCode: string;
  name: string;
  questionCount: number;
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  optionLabels: AnswerOption[];
  optionsCount: number;
}

export interface ExamSessionItem {
  sessionNumber: number;
  name: string;
  questionCount: number;
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  sections: ExamSessionSectionItem[];
}

export interface ExamSubjectSummaryItem {
  subjectCode: string;
  name: string;
  totalQuestions: number;
  sessionNumbers: number[];
  maxOptionsCount: number;
}

export interface ExamSessionConfig {
  version: 1;
  totalQuestions: number;
  maxOptionsCount: number;
  sessions: ExamSessionItem[];
  subjects: ExamSubjectSummaryItem[];
}

export interface ExamItem {
  id: string;
  organizationId: string;
  courseId: string;
  createdByUserId: string;
  title: string;
  type: ExamType;
  templateType: ExamTemplateType;
  totalQuestions: number;
  optionsCount: number;
  sessionConfig: ExamSessionConfig | null;
  status: ExamStatus;
  publishedAt: string | null;
  course: ExamCourseItem;
  createdByUser: ExamCreatedByItem;
  createdAt: string;
  updatedAt: string;
}

export interface ExamResponse {
  message: string;
  data: ExamItem;
}

export interface ExamListResponse {
  message: string;
  data: ExamItem[];
  meta: {
    total: number;
  };
}

export interface StandardExamInput {
  title: string;
  type: "STANDARD";
  totalQuestions: number;
  optionsCount: number;
  courseId: string;
  status: ExamStatus;
}

export interface SimulacroSectionInput {
  subjectCode: string;
  name: string;
  questionCount: number;
  optionLabels: AnswerOption[];
}

export interface SimulacroSessionInput {
  sessionNumber: 1 | 2;
  name: string;
  sections: SimulacroSectionInput[];
}

export interface SimulacroExamInput {
  title: string;
  type: "SIMULACRO_ICFES";
  templateType: SimulacroExamTemplateType;
  totalQuestions: number;
  optionsCount: number;
  courseId: string;
  status: ExamStatus;
  sessionConfig: {
    sessions: SimulacroSessionInput[];
  };
}

export type ExamInput = StandardExamInput | SimulacroExamInput;

export interface SimulacroSectionFormValue {
  id: string;
  name: string;
  questionCount: string;
  optionPreset: SimulacroOptionPreset;
}

export interface SimulacroSessionFormValue {
  sessionNumber: 1 | 2;
  sections: SimulacroSectionFormValue[];
}

export interface ExamFormValues {
  title: string;
  type: ExamType;
  templateType: ExamTemplateType;
  totalQuestions: string;
  optionsCount: string;
  courseId: string;
  status: ExamStatus;
  sessions: [SimulacroSessionFormValue, SimulacroSessionFormValue];
}

export interface SimulacroSectionFormErrors {
  name?: string;
  questionCount?: string;
  optionPreset?: string;
}

export interface SimulacroSessionFormErrors {
  sections?: string;
  items: SimulacroSectionFormErrors[];
}

export interface ExamFormErrors {
  title?: string;
  type?: string;
  templateType?: string;
  totalQuestions?: string;
  optionsCount?: string;
  courseId?: string;
  status?: string;
  sessionConfig?: string;
  sessions?: [SimulacroSessionFormErrors, SimulacroSessionFormErrors];
}

export interface ExamAnswerKeyEntryItem {
  questionNumber: number;
  correctOption: AnswerOption;
  scoreWeight: number;
}

export interface ExamAnswerKeyItem {
  id: string;
  examId: string;
  version: number;
  type: ExamType;
  templateType: ExamTemplateType;
  totalQuestions: number;
  optionsCount: number;
  sessionConfig: ExamSessionConfig | null;
  breakdown: ExamAnswerKeyBreakdown | null;
  answers: ExamAnswerKeyEntryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ExamAnswerKeyResponse {
  message: string;
  data: ExamAnswerKeyItem;
}

export interface ExamAnswerKeySectionBreakdownItem {
  sectionCode: string;
  subjectCode: string;
  name: string;
  sessionNumber: number;
  questionCount: number;
  questionStart: number;
  questionEnd: number;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  optionLabels: AnswerOption[];
  totalWeight: number;
}

export interface ExamAnswerKeySessionBreakdownItem {
  sessionNumber: number;
  name: string;
  questionCount: number;
  totalWeight: number;
  sections: ExamAnswerKeySectionBreakdownItem[];
}

export interface ExamAnswerKeySubjectBreakdownItem {
  subjectCode: string;
  name: string;
  questionCount: number;
  totalWeight: number;
  sessionNumbers: number[];
  icfesComponentWeight: number | null;
  includedInEstimatedGlobal: boolean;
}

export interface ExamAnswerKeyEstimatedGlobalBlueprint {
  formula: string;
  requiredSubjectCodes: string[];
  availableSubjectCodes: string[];
  missingSubjectCodes: string[];
  ready: boolean;
}

export interface ExamAnswerKeyBreakdown {
  totalWeight: number;
  sessions: ExamAnswerKeySessionBreakdownItem[];
  subjects: ExamAnswerKeySubjectBreakdownItem[];
  estimatedGlobal: ExamAnswerKeyEstimatedGlobalBlueprint;
}

export interface ExamAnswerKeyDraftItem {
  questionNumber: number;
  displayQuestionNumber: number;
  allowedOptions: AnswerOption[];
  sessionNumber: number;
  sessionName: string;
  subjectCode: string | null;
  subjectName: string;
  sectionCode: string | null;
  correctOption: AnswerOption | "";
  scoreWeight: string;
}

export interface SaveExamAnswerKeyInput {
  answers: ExamAnswerKeyEntryItem[];
}

export interface ExamSheetStudentItem {
  id: string;
  studentCode: string;
  firstName: string;
  lastName: string | null;
}

export interface ExamSheetItem {
  id: string;
  examId: string;
  studentId: string;
  uniquePrintCode: string;
  status: string;
  pdfUrl: string | null;
  student: ExamSheetStudentItem;
  createdAt: string;
  updatedAt: string;
}

export interface ExamSheetGenerationResponse {
  message: string;
  data: ExamSheetItem[];
  meta: {
    totalStudentsInCourse: number;
    createdCount: number;
    existingCount: number;
  };
}

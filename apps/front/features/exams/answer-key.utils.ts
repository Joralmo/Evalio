"use client";

import type {
  AnswerOption,
  ExamAnswerKeyBreakdown,
  ExamAnswerKeyDraftItem,
  ExamAnswerKeyEntryItem,
  ExamItem,
  ExamSessionSectionItem,
} from "@/features/exams/exams.types";
import * as XLSX from "xlsx";

const ALL_OPTIONS: AnswerOption[] = ["A", "B", "C", "D", "E", "F", "G", "H"];
const ESTIMATED_GLOBAL_WEIGHTS = new Map<string, number>([
  ["LECTURA_CRITICA", 3],
  ["MATEMATICAS", 3],
  ["CIENCIAS_NATURALES", 3],
  ["SOCIALES_CIUDADANAS", 3],
  ["INGLES", 1],
]);

export interface AnswerKeySectionDraftGroup {
  sectionCode: string | null;
  subjectCode: string | null;
  subjectName: string;
  sessionNumber: number;
  sessionName: string;
  displayQuestionStart: number;
  displayQuestionEnd: number;
  optionLabels: AnswerOption[];
  totalWeight: number;
  items: ExamAnswerKeyDraftItem[];
}

export interface AnswerKeySessionDraftGroup {
  sessionNumber: number;
  sessionName: string;
  questionCount: number;
  totalWeight: number;
  sections: AnswerKeySectionDraftGroup[];
}

export interface AnswerKeySubjectDraftSummary {
  subjectCode: string;
  subjectName: string;
  questionCount: number;
  totalWeight: number;
  sessionNumbers: number[];
  icfesComponentWeight: number | null;
  includedInEstimatedGlobal: boolean;
}

export interface AnswerKeyDraftSummary {
  totalWeight: number;
  sessions: AnswerKeySessionDraftGroup[];
  subjects: AnswerKeySubjectDraftSummary[];
  estimatedGlobal: {
    formula: string;
    requiredSubjectCodes: string[];
    availableSubjectCodes: string[];
    missingSubjectCodes: string[];
    ready: boolean;
  };
}

const EXCEL_TEMPLATE_HEADERS = [
  "sesion",
  "preguntaVisible",
  "materia",
  "respuestaCorrecta",
  "puntaje",
] as const;

const EXCEL_HEADER_ALIASES = {
  sesion: ["sesion", "session", "sessionnumber"],
  preguntaVisible: [
    "preguntavisible",
    "pregunta",
    "numeropregunta",
    "displayquestionnumber",
  ],
  materia: ["materia", "seccion", "subject", "subjectcode"],
  respuestaCorrecta: [
    "respuestacorrecta",
    "respuesta",
    "correctoption",
    "opcioncorrecta",
  ],
  puntaje: ["puntaje", "peso", "scoreweight", "valor"],
} satisfies Record<(typeof EXCEL_TEMPLATE_HEADERS)[number], string[]>;

export function buildAnswerKeyDraft(
  exam: ExamItem,
  answers: ExamAnswerKeyEntryItem[],
): ExamAnswerKeyDraftItem[] {
  const answersMap = new Map(
    answers.map((answer) => [answer.questionNumber, answer]),
  );

  if (exam.type !== "SIMULACRO_ICFES" || !exam.sessionConfig) {
    const allowedOptions = ALL_OPTIONS.slice(0, exam.optionsCount);

    return Array.from({ length: exam.totalQuestions }, (_, index) => {
      const questionNumber = index + 1;
      const storedAnswer = answersMap.get(questionNumber);

      return {
        questionNumber,
        displayQuestionNumber: questionNumber,
        allowedOptions,
        sessionNumber: 1,
        sessionName: "Examen completo",
        subjectCode: null,
        subjectName: "Examen completo",
        sectionCode: null,
        correctOption: storedAnswer?.correctOption ?? "",
        scoreWeight: String(storedAnswer?.scoreWeight ?? 1),
      };
    });
  }

  return exam.sessionConfig.sessions.flatMap((session) =>
    session.sections.flatMap((section) =>
      buildDraftItemsFromSection(section, session.sessionNumber, session.name, answersMap),
    ),
  );
}

export function validateAnswerKeyDraft(
  draft: ExamAnswerKeyDraftItem[],
  totalQuestions: number,
): string | null {
  if (draft.length !== totalQuestions) {
    return `La clave debe contener exactamente ${totalQuestions} preguntas.`;
  }

  for (const item of draft) {
    if (!item.correctOption) {
      return `Debes seleccionar una respuesta correcta para la pregunta ${item.displayQuestionNumber} de la sesión ${item.sessionNumber}.`;
    }

    if (!item.allowedOptions.includes(item.correctOption)) {
      return `La pregunta ${item.displayQuestionNumber} de la sesión ${item.sessionNumber} solo admite ${item.allowedOptions.join(", ")}.`;
    }

    const scoreWeight = Number(item.scoreWeight);
    if (!Number.isFinite(scoreWeight) || scoreWeight < 0) {
      return `El puntaje de la pregunta ${item.displayQuestionNumber} de la sesión ${item.sessionNumber} debe ser un número válido mayor o igual a 0.`;
    }
  }

  return null;
}

export function buildAnswerKeyDraftSummary(
  draft: ExamAnswerKeyDraftItem[],
): AnswerKeyDraftSummary {
  const sessionMap = new Map<number, AnswerKeySessionDraftGroup>();
  const subjectMap = new Map<string, AnswerKeySubjectDraftSummary>();

  for (const item of draft) {
    const itemWeight = Number(item.scoreWeight) || 0;
    const sessionKey = item.sessionNumber;
    const sectionKey =
      item.sectionCode ?? `STANDARD-${item.sessionNumber}-${item.subjectName}`;
    const subjectKey = item.subjectCode ?? sectionKey;
    const currentSession = sessionMap.get(sessionKey);

    if (!currentSession) {
      sessionMap.set(sessionKey, {
        sessionNumber: item.sessionNumber,
        sessionName: item.sessionName,
        questionCount: 0,
        totalWeight: 0,
        sections: [],
      });
    }

    const session = sessionMap.get(sessionKey)!;
    session.questionCount += 1;
    session.totalWeight = Number((session.totalWeight + itemWeight).toFixed(2));

    let section = session.sections.find(
      (candidate) => candidate.sectionCode === item.sectionCode,
    );

    if (!section) {
      section = {
        sectionCode: item.sectionCode,
        subjectCode: item.subjectCode,
        subjectName: item.subjectName,
        sessionNumber: item.sessionNumber,
        sessionName: item.sessionName,
        displayQuestionStart: item.displayQuestionNumber,
        displayQuestionEnd: item.displayQuestionNumber,
        optionLabels: item.allowedOptions,
        totalWeight: 0,
        items: [],
      };
      session.sections.push(section);
    }

    section.items.push(item);
    section.displayQuestionStart = Math.min(
      section.displayQuestionStart,
      item.displayQuestionNumber,
    );
    section.displayQuestionEnd = Math.max(
      section.displayQuestionEnd,
      item.displayQuestionNumber,
    );
    section.totalWeight = Number((section.totalWeight + itemWeight).toFixed(2));

    const existingSubject = subjectMap.get(subjectKey);

    if (existingSubject) {
      existingSubject.questionCount += 1;
      existingSubject.totalWeight = Number(
        (existingSubject.totalWeight + itemWeight).toFixed(2),
      );
      if (!existingSubject.sessionNumbers.includes(item.sessionNumber)) {
        existingSubject.sessionNumbers.push(item.sessionNumber);
        existingSubject.sessionNumbers.sort((left, right) => left - right);
      }
    } else {
      const icfesComponentWeight =
        item.subjectCode !== null
          ? ESTIMATED_GLOBAL_WEIGHTS.get(item.subjectCode) ?? null
          : null;

      subjectMap.set(subjectKey, {
        subjectCode: subjectKey,
        subjectName: item.subjectName,
        questionCount: 1,
        totalWeight: itemWeight,
        sessionNumbers: [item.sessionNumber],
        icfesComponentWeight,
        includedInEstimatedGlobal: icfesComponentWeight !== null,
      });
    }
  }

  const sessions = Array.from(sessionMap.values()).sort(
    (left, right) => left.sessionNumber - right.sessionNumber,
  );
  const subjects = Array.from(subjectMap.values()).sort((left, right) =>
    left.subjectName.localeCompare(right.subjectName),
  );
  const requiredSubjectCodes = Array.from(ESTIMATED_GLOBAL_WEIGHTS.keys());
  const availableSubjectCodes = subjects
    .filter((subject) => subject.includedInEstimatedGlobal)
    .map((subject) => subject.subjectCode)
    .sort();
  const missingSubjectCodes = requiredSubjectCodes.filter(
    (subjectCode) => !availableSubjectCodes.includes(subjectCode),
  );

  return {
    totalWeight: Number(
      sessions.reduce((sum, session) => sum + session.totalWeight, 0).toFixed(2),
    ),
    sessions,
    subjects,
    estimatedGlobal: {
      formula:
        "PG = ((3*LC + 3*MA + 3*CN + 3*SC + IN) / 13) * 5 (estimado)",
      requiredSubjectCodes,
      availableSubjectCodes,
      missingSubjectCodes,
      ready: missingSubjectCodes.length === 0,
    },
  };
}

export function draftToSaveInput(
  draft: ExamAnswerKeyDraftItem[],
): { answers: ExamAnswerKeyEntryItem[] } {
  return {
    answers: draft.map((item) => ({
      questionNumber: item.questionNumber,
      correctOption: item.correctOption as AnswerOption,
      scoreWeight: Number(item.scoreWeight),
    })),
  };
}

export function updateDraftOption(
  draft: ExamAnswerKeyDraftItem[],
  questionNumber: number,
  correctOption: AnswerOption,
): ExamAnswerKeyDraftItem[] {
  return draft.map((item) =>
    item.questionNumber === questionNumber ? { ...item, correctOption } : item,
  );
}

export function updateDraftWeight(
  draft: ExamAnswerKeyDraftItem[],
  questionNumber: number,
  scoreWeight: string,
): ExamAnswerKeyDraftItem[] {
  return draft.map((item) =>
    item.questionNumber === questionNumber ? { ...item, scoreWeight } : item,
  );
}

export function applyImportedDraftRows(
  draft: ExamAnswerKeyDraftItem[],
  updates: Map<number, { correctOption: AnswerOption; scoreWeight: string }>,
): ExamAnswerKeyDraftItem[] {
  return draft.map((item) => {
    const importedValue = updates.get(item.questionNumber);

    if (!importedValue) {
      return item;
    }

    return {
      ...item,
      correctOption: importedValue.correctOption,
      scoreWeight: importedValue.scoreWeight,
    };
  });
}

export function downloadSimulacroAnswerKeyTemplate(exam: ExamItem): void {
  if (exam.type !== "SIMULACRO_ICFES" || !exam.sessionConfig) {
    throw new Error("La plantilla de Excel solo está disponible para simulacros.");
  }

  const workbook = XLSX.utils.book_new();
  const templateRows: Array<[number, number, string, string, number]> = [];
  const referenceRows: Array<[string | number, string, string, string, string]> = [
    ["sesion", "materia", "codigo", "preguntas", "opciones"],
  ];

  for (const session of exam.sessionConfig.sessions) {
    for (const section of session.sections) {
      referenceRows.push([
        session.sessionNumber,
        section.name,
        section.subjectCode,
        `${section.displayQuestionStart}-${section.displayQuestionEnd}`,
        section.optionLabels.join(", "),
      ]);

      for (
        let questionNumber = section.questionStart;
        questionNumber <= section.questionEnd;
        questionNumber += 1
      ) {
        const displayQuestionNumber =
          section.displayQuestionStart + (questionNumber - section.questionStart);
        templateRows.push([
          session.sessionNumber,
          displayQuestionNumber,
          section.name,
          "",
          1,
        ]);
      }
    }
  }

  const templateSheet = XLSX.utils.aoa_to_sheet([
    EXCEL_TEMPLATE_HEADERS as unknown as string[],
    ...templateRows,
  ]);
  templateSheet["!cols"] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 12 },
  ];

  const referenceSheet = XLSX.utils.aoa_to_sheet(referenceRows);
  referenceSheet["!cols"] = [
    { wch: 10 },
    { wch: 28 },
    { wch: 24 },
    { wch: 20 },
    { wch: 18 },
  ];

  XLSX.utils.book_append_sheet(workbook, templateSheet, "respuestas");
  XLSX.utils.book_append_sheet(workbook, referenceSheet, "referencia");
  XLSX.writeFileXLSX(workbook, `${slugify(exam.title)}-clave-simulacro.xlsx`);
}

export async function parseSimulacroAnswerKeyExcel(
  file: File,
  exam: ExamItem,
  draft: ExamAnswerKeyDraftItem[],
): Promise<{
  importedDraft: ExamAnswerKeyDraftItem[];
  importedCount: number;
}> {
  if (exam.type !== "SIMULACRO_ICFES" || !exam.sessionConfig) {
    throw new Error("La importación desde Excel solo está disponible para simulacros.");
  }

  const fileBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(fileBuffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error("El archivo no contiene una hoja válida.");
  }

  const sheet = workbook.Sheets[firstSheetName];
  const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
  });

  if (sheetRows.length === 0) {
    throw new Error("El archivo está vacío.");
  }

  const headerIndexes = buildExcelHeaderIndexes(
    (sheetRows[0] ?? []).map((cell) => normalizeHeader(cell)),
  );

  for (const requiredColumn of EXCEL_TEMPLATE_HEADERS.slice(0, 4)) {
    if (!(requiredColumn in headerIndexes)) {
      throw new Error(
        `El archivo debe incluir la columna "${requiredColumn}". Descarga la plantilla y vuelve a intentarlo.`,
      );
    }
  }

  const draftBySessionAndDisplay = new Map(
    draft.map((item) => [
      `${item.sessionNumber}:${item.displayQuestionNumber}`,
      item,
    ]),
  );
  const updates = new Map<number, { correctOption: AnswerOption; scoreWeight: string }>();
  const seenKeys = new Set<string>();
  const errors: string[] = [];

  sheetRows.slice(1).forEach((row, rowIndex) => {
    const rowNumber = rowIndex + 2;
    const sessionNumber = Number(readCell(row, headerIndexes.sesion));
    const displayQuestionNumber = Number(
      readCell(row, headerIndexes.preguntaVisible),
    );
    const subjectName = readCell(row, headerIndexes.materia);
    const correctOption = readCell(
      row,
      headerIndexes.respuestaCorrecta,
    ).toUpperCase() as AnswerOption;
    const scoreWeightValue =
      headerIndexes.puntaje !== undefined
        ? readCell(row, headerIndexes.puntaje)
        : "";

    if (
      !sessionNumber &&
      !displayQuestionNumber &&
      subjectName.length === 0 &&
      correctOption.length === 0 &&
      scoreWeightValue.length === 0
    ) {
      return;
    }

    const lookupKey = `${sessionNumber}:${displayQuestionNumber}`;
    const draftItem = draftBySessionAndDisplay.get(lookupKey);

    if (!draftItem) {
      errors.push(
        `Fila ${rowNumber}: no existe la pregunta ${displayQuestionNumber} en la sesión ${sessionNumber}.`,
      );
      return;
    }

    if (subjectName.length > 0) {
      const importedSubjectCode = normalizeSubjectCode(subjectName);
      const expectedSubjectCode = draftItem.subjectCode ?? importedSubjectCode;

      if (importedSubjectCode !== expectedSubjectCode) {
        errors.push(
          `Fila ${rowNumber}: la materia no coincide con la pregunta ${displayQuestionNumber} de la sesión ${sessionNumber}.`,
        );
        return;
      }
    }

    if (!draftItem.allowedOptions.includes(correctOption)) {
      errors.push(
        `Fila ${rowNumber}: la respuesta ${correctOption || "(vacía)"} no es válida para la pregunta ${displayQuestionNumber} de la sesión ${sessionNumber}.`,
      );
      return;
    }

    if (seenKeys.has(lookupKey)) {
      errors.push(
        `Fila ${rowNumber}: la pregunta ${displayQuestionNumber} de la sesión ${sessionNumber} está repetida.`,
      );
      return;
    }

    const scoreWeight = scoreWeightValue.length > 0 ? scoreWeightValue : "1";
    const numericScoreWeight = Number(scoreWeight);

    if (!Number.isFinite(numericScoreWeight) || numericScoreWeight < 0) {
      errors.push(
        `Fila ${rowNumber}: el puntaje debe ser un número válido mayor o igual a 0.`,
      );
      return;
    }

    seenKeys.add(lookupKey);
    updates.set(draftItem.questionNumber, {
      correctOption,
      scoreWeight: String(numericScoreWeight),
    });
  });

  if (errors.length > 0) {
    throw new Error(errors.slice(0, 8).join(" "));
  }

  return {
    importedDraft: applyImportedDraftRows(draft, updates),
    importedCount: updates.size,
  };
}

export function buildBreakdownFromStoredOrDraft(
  storedBreakdown: ExamAnswerKeyBreakdown | null,
  draft: ExamAnswerKeyDraftItem[],
): AnswerKeyDraftSummary {
  if (!storedBreakdown) {
    return buildAnswerKeyDraftSummary(draft);
  }

  return buildAnswerKeyDraftSummary(draft);
}

function buildDraftItemsFromSection(
  section: ExamSessionSectionItem,
  sessionNumber: number,
  sessionName: string,
  answersMap: Map<number, ExamAnswerKeyEntryItem>,
): ExamAnswerKeyDraftItem[] {
  return Array.from({ length: section.questionCount }, (_, index) => {
    const questionNumber = section.questionStart + index;
    const displayQuestionNumber = section.displayQuestionStart + index;
    const storedAnswer = answersMap.get(questionNumber);

    return {
      questionNumber,
      displayQuestionNumber,
      allowedOptions: [...section.optionLabels],
      sessionNumber,
      sessionName,
      subjectCode: section.subjectCode,
      subjectName: section.name,
      sectionCode: section.sectionCode,
      correctOption: storedAnswer?.correctOption ?? "",
      scoreWeight: String(storedAnswer?.scoreWeight ?? 1),
    };
  });
}

function buildExcelHeaderIndexes(headers: string[]): Record<string, number> {
  return headers.reduce<Record<string, number>>((accumulator, header, index) => {
    for (const [key, aliases] of Object.entries(EXCEL_HEADER_ALIASES)) {
      if (aliases.includes(header)) {
        accumulator[key] = index;
      }
    }

    return accumulator;
  }, {});
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, "");
}

function readCell(row: unknown[], columnIndex: number | undefined): string {
  if (columnIndex === undefined) {
    return "";
  }

  return String(row[columnIndex] ?? "").trim();
}

function normalizeSubjectCode(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

"use client";

import type { CourseItem } from "@/features/courses/courses.types";
import type {
  StudentImportPreview,
  StudentImportPreviewRow,
  StudentInput,
} from "@/features/students/students.types";
import * as XLSX from "xlsx";

const TEMPLATE_COLUMNS = [
  {
    key: "studentCode",
    label: "codigoEstudiante",
    aliases: ["studentcode", "codigoestudiante"],
  },
  {
    key: "firstName",
    label: "nombres",
    aliases: ["firstname", "nombres"],
  },
  {
    key: "lastName",
    label: "apellidos",
    aliases: ["lastname", "apellidos"],
  },
  {
    key: "courseCode",
    label: "codigoCurso",
    aliases: ["coursecode", "codigocurso"],
  },
] as const;
export const STUDENT_IMPORT_BATCH_SIZE = 200;

export function downloadStudentsTemplate(courses: CourseItem[]): void {
  const workbook = XLSX.utils.book_new();

  const templateSheet = XLSX.utils.aoa_to_sheet([
    TEMPLATE_COLUMNS.map((column) => column.label),
  ]);
  templateSheet["!cols"] = [
    { wch: 18 },
    { wch: 24 },
    { wch: 24 },
    { wch: 18 },
  ];

  XLSX.utils.book_append_sheet(workbook, templateSheet, "estudiantes");

  const coursesSheetRows = [["codigo", "curso"], ...courses.map((course) => [course.code, course.name])];
  const coursesSheet = XLSX.utils.aoa_to_sheet(coursesSheetRows);
  coursesSheet["!cols"] = [{ wch: 18 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(workbook, coursesSheet, "cursos");

  XLSX.writeFileXLSX(workbook, "evalio-students-template.xlsx");
}

export async function parseStudentsExcelFile(
  file: File,
  courses: CourseItem[],
): Promise<StudentImportPreview> {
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

  const headerRow = sheetRows[0] ?? [];
  const normalizedHeaders = headerRow.map((cell) => normalizeHeader(cell));
  const headerIndexes = buildHeaderIndexes(normalizedHeaders);

  for (const column of TEMPLATE_COLUMNS) {
    if (!(column.key in headerIndexes)) {
      throw new Error(
        `La plantilla debe incluir la columna "${column.label}". Descarga la plantilla e inténtalo de nuevo.`,
      );
    }
  }

  const courseByCode = new Map(
    courses.map((course) => [course.code.trim().toUpperCase(), course]),
  );

  const rawRows = sheetRows
    .slice(1)
    .map((row, index) => ({
      rowNumber: index + 2,
      studentCode: readCell(row, headerIndexes.studentCode).toUpperCase(),
      firstName: readCell(row, headerIndexes.firstName),
      lastName: readCell(row, headerIndexes.lastName),
      courseCode: readCell(row, headerIndexes.courseCode).toUpperCase(),
    }))
    .filter((row) =>
      [row.studentCode, row.firstName, row.lastName, row.courseCode].some(
        (value) => value.length > 0,
      ),
    );

  if (rawRows.length === 0) {
    throw new Error(
      "La hoja no contiene filas con datos. Pega estudiantes debajo de los encabezados e intenta de nuevo.",
    );
  }

  const duplicatedCodes = findDuplicatedCodes(rawRows.map((row) => row.studentCode));

  const previewRows: StudentImportPreviewRow[] = rawRows.map((row) => {
    const errors: string[] = [];
    const course = row.courseCode ? courseByCode.get(row.courseCode) : undefined;

    if (row.studentCode.length < 2) {
      errors.push("Código inválido o vacío.");
    } else if (!/^[A-Z0-9_-]+$/.test(row.studentCode)) {
      errors.push("El código solo admite letras, números, guiones y guion bajo.");
    }

    if (row.firstName.length < 2) {
      errors.push("Los nombres son obligatorios.");
    } else if (row.firstName.length > 120) {
      errors.push("Los nombres superan el máximo permitido.");
    }

    if (row.lastName.length === 1) {
      errors.push("Los apellidos deben tener al menos 2 caracteres o dejarse vacíos.");
    } else if (row.lastName.length > 120) {
      errors.push("Los apellidos superan el máximo permitido.");
    }

    if (row.courseCode.length > 0 && !course) {
      errors.push("El código del curso no existe en Evalio.");
    }

    if (duplicatedCodes.has(row.studentCode)) {
      errors.push("El código del estudiante está repetido dentro del archivo.");
    }

    return {
      rowNumber: row.rowNumber,
      studentCode: row.studentCode,
      firstName: row.firstName,
      lastName: row.lastName,
      courseCode: row.courseCode,
      courseId: course?.id ?? null,
      courseName: course?.name ?? null,
      errors,
    };
  });

  const validStudents: StudentInput[] = previewRows
    .filter((row) => row.errors.length === 0)
    .map((row) => ({
      studentCode: row.studentCode,
      firstName: row.firstName,
      lastName: row.lastName.length > 0 ? row.lastName : null,
      courseId: row.courseId,
    }));

  return {
    rows: previewRows,
    validStudents,
    totalCount: previewRows.length,
    validCount: validStudents.length,
    invalidCount: previewRows.length - validStudents.length,
  };
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

function buildHeaderIndexes(headers: string[]): Record<string, number> {
  return headers.reduce<Record<string, number>>((accumulator, header, index) => {
    const matchedColumn = TEMPLATE_COLUMNS.find((column) =>
      column.aliases.includes(header),
    );

    if (matchedColumn) {
      accumulator[matchedColumn.key] = index;
    }

    return accumulator;
  }, {});
}

function readCell(row: unknown[], columnIndex: number): string {
  return String(row[columnIndex] ?? "").trim();
}

function findDuplicatedCodes(codes: string[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const code of codes) {
    if (!code) {
      continue;
    }

    if (seen.has(code)) {
      duplicates.add(code);
    } else {
      seen.add(code);
    }
  }

  return duplicates;
}

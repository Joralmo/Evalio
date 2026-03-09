import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Course } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { ImportStudentsFromExcelDto } from './dto/import-students-from-excel.dto';
import { QueryStudentsDto } from './dto/query-students.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import type {
  StudentImportResponse,
  StudentItem,
  StudentListResponse,
  StudentResponse,
  StudentWithCourse,
} from './students.types';
import { studentWithCourseArgs } from './students.types';

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    createStudentDto: CreateStudentDto,
  ): Promise<StudentResponse> {
    const courseId = await this.resolveCourseIdOrThrow(
      organizationId,
      createStudentDto.courseId,
    );

    try {
      const student = await this.prisma.student.create({
        data: {
          organizationId,
          courseId,
          studentCode: this.normalizeStudentCode(createStudentDto.studentCode),
          firstName: createStudentDto.firstName.trim(),
          lastName: this.normalizeOptionalName(createStudentDto.lastName),
        },
        include: studentWithCourseArgs.include,
      });

      return {
        message: 'Estudiante creado correctamente.',
        data: this.toStudentItem(student),
      };
    } catch (error) {
      this.handleStudentConflict(error);
    }
  }

  async findAll(
    authenticatedOrganizationId: string,
    query: QueryStudentsDto,
  ): Promise<StudentListResponse> {
    const organizationId = this.resolveOrganizationFilterOrThrow(
      authenticatedOrganizationId,
      query.organizationId,
    );

    const courseId = await this.resolveCourseFilterOrThrow(
      organizationId,
      query.courseId,
    );

    const students = await this.prisma.student.findMany({
      where: {
        organizationId,
        courseId,
      },
      include: studentWithCourseArgs.include,
      orderBy: [{ studentCode: 'asc' }, { firstName: 'asc' }],
    });

    return {
      message: 'Estudiantes cargados correctamente.',
      data: students.map((student) => this.toStudentItem(student)),
      meta: {
        total: students.length,
        filters: {
          organizationId,
          courseId: courseId ?? null,
        },
      },
    };
  }

  async findOne(
    organizationId: string,
    studentId: string,
  ): Promise<StudentResponse> {
    const student = await this.findOwnedStudentOrThrow(
      organizationId,
      studentId,
    );

    return {
      message: 'Estudiante cargado correctamente.',
      data: this.toStudentItem(student),
    };
  }

  async update(
    organizationId: string,
    studentId: string,
    updateStudentDto: UpdateStudentDto,
  ): Promise<StudentResponse> {
    const hasFieldsToUpdate =
      updateStudentDto.studentCode !== undefined ||
      updateStudentDto.firstName !== undefined ||
      updateStudentDto.lastName !== undefined ||
      Object.prototype.hasOwnProperty.call(updateStudentDto, 'courseId');

    if (!hasFieldsToUpdate) {
      throw new BadRequestException(
        'Debes cambiar al menos un dato del estudiante.',
      );
    }

    await this.findOwnedStudentOrThrow(organizationId, studentId);

    const data: Prisma.StudentUpdateInput = {};

    if (updateStudentDto.studentCode !== undefined) {
      data.studentCode = this.normalizeStudentCode(
        updateStudentDto.studentCode,
      );
    }

    if (updateStudentDto.firstName !== undefined) {
      data.firstName = updateStudentDto.firstName.trim();
    }

    if (updateStudentDto.lastName !== undefined) {
      data.lastName = this.normalizeOptionalName(updateStudentDto.lastName);
    }

    if (Object.prototype.hasOwnProperty.call(updateStudentDto, 'courseId')) {
      const courseId = await this.resolveCourseIdOrThrow(
        organizationId,
        updateStudentDto.courseId,
      );

      data.course = courseId
        ? {
            connect: { id: courseId },
          }
        : {
            disconnect: true,
          };
    }

    try {
      const student = await this.prisma.student.update({
        where: { id: studentId },
        data,
        include: studentWithCourseArgs.include,
      });

      return {
        message: 'Estudiante actualizado correctamente.',
        data: this.toStudentItem(student),
      };
    } catch (error) {
      this.handleStudentConflict(error);
    }
  }

  async remove(
    organizationId: string,
    studentId: string,
  ): Promise<{ message: string }> {
    const student = await this.findOwnedStudentOrThrow(
      organizationId,
      studentId,
    );

    const examSheetCount = await this.prisma.examSheet.count({
      where: { studentId: student.id },
    });

    if (examSheetCount > 0) {
      throw new ConflictException(
        'No se puede eliminar este estudiante porque ya tiene hojas asociadas.',
      );
    }

    await this.prisma.student.delete({
      where: { id: student.id },
    });

    return {
      message: 'Estudiante eliminado correctamente.',
    };
  }

  async importFromExcel(
    organizationId: string,
    importDto: ImportStudentsFromExcelDto,
  ): Promise<StudentImportResponse> {
    if (importDto.students.length === 0) {
      throw new BadRequestException(
        'Debes enviar al menos un estudiante para importar.',
      );
    }

    const normalizedRows = importDto.students.map((student) => ({
      studentCode: this.normalizeStudentCode(student.studentCode),
      firstName: student.firstName.trim(),
      lastName: this.normalizeOptionalName(student.lastName),
      courseId: this.normalizeCourseId(student.courseId),
    }));

    const duplicateCodes = this.findDuplicateStudentCodes(
      normalizedRows.map((row) => row.studentCode),
    );

    if (duplicateCodes.length > 0) {
      throw new BadRequestException(
        `Hay códigos de estudiante repetidos en el archivo: ${duplicateCodes.join(', ')}.`,
      );
    }

    const uniqueCourseIds = Array.from(
      new Set(
        normalizedRows
          .map((row) => row.courseId)
          .filter((courseId): courseId is string => Boolean(courseId)),
      ),
    );

    if (uniqueCourseIds.length > 0) {
      const existingCourses = await this.prisma.course.findMany({
        where: {
          organizationId,
          id: { in: uniqueCourseIds },
        },
        select: { id: true },
      });

      const validCourseIds = new Set(
        existingCourses.map((course) => course.id),
      );
      const missingCourseIds = uniqueCourseIds.filter(
        (courseId) => !validCourseIds.has(courseId),
      );

      if (missingCourseIds.length > 0) {
        throw new NotFoundException(
          `Algunos cursos no existen en esta organización: ${missingCourseIds.join(', ')}.`,
        );
      }
    }

    const existingStudents = await this.prisma.student.findMany({
      where: {
        organizationId,
        studentCode: { in: normalizedRows.map((row) => row.studentCode) },
      },
      select: { studentCode: true },
    });

    if (existingStudents.length > 0) {
      throw new ConflictException(
        `Algunos códigos de estudiante ya existen: ${existingStudents
          .map((student) => student.studentCode)
          .join(', ')}.`,
      );
    }

    const createdStudents = await this.prisma.$transaction((tx) =>
      Promise.all(
        normalizedRows.map((student) =>
          tx.student.create({
            data: {
              organizationId,
              courseId: student.courseId,
              studentCode: student.studentCode,
              firstName: student.firstName,
              lastName: student.lastName,
            },
            include: studentWithCourseArgs.include,
          }),
        ),
      ),
    );

    return {
      message:
        'Estudiantes importados correctamente.',
      data: createdStudents.map((student) => this.toStudentItem(student)),
      meta: {
        received: normalizedRows.length,
        created: createdStudents.length,
      },
    };
  }

  private async findOwnedStudentOrThrow(
    organizationId: string,
    studentId: string,
  ): Promise<StudentWithCourse> {
    const student = await this.prisma.student.findFirst({
      where: {
        id: studentId,
        organizationId,
      },
      include: studentWithCourseArgs.include,
    });

    if (!student) {
      throw new NotFoundException('No encontramos el estudiante solicitado.');
    }

    return student;
  }

  private async resolveCourseFilterOrThrow(
    organizationId: string,
    courseId?: string,
  ): Promise<string | undefined> {
    if (courseId === undefined) {
      return undefined;
    }

    const normalizedCourseId = this.normalizeCourseId(courseId);
    if (!normalizedCourseId) {
      return undefined;
    }

    await this.findCourseInOrganizationOrThrow(
      organizationId,
      normalizedCourseId,
    );
    return normalizedCourseId;
  }

  private async resolveCourseIdOrThrow(
    organizationId: string,
    courseId?: string | null,
  ): Promise<string | null> {
    const normalizedCourseId = this.normalizeCourseId(courseId);
    if (!normalizedCourseId) {
      return null;
    }

    await this.findCourseInOrganizationOrThrow(
      organizationId,
      normalizedCourseId,
    );
    return normalizedCourseId;
  }

  private async findCourseInOrganizationOrThrow(
    organizationId: string,
    courseId: string,
  ): Promise<Course> {
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        organizationId,
      },
    });

    if (!course) {
      throw new NotFoundException('No encontramos ese curso en esta organización.');
    }

    return course;
  }

  private resolveOrganizationFilterOrThrow(
    authenticatedOrganizationId: string,
    requestedOrganizationId?: string,
  ): string {
    if (
      requestedOrganizationId !== undefined &&
      requestedOrganizationId !== authenticatedOrganizationId
    ) {
      throw new BadRequestException(
        'Solo puedes consultar la información de tu organización.',
      );
    }

    return authenticatedOrganizationId;
  }

  private normalizeStudentCode(studentCode: string): string {
    return studentCode.trim().toUpperCase();
  }

  private normalizeOptionalName(name?: string | null): string | null {
    if (typeof name !== 'string') {
      return null;
    }

    const trimmedName = name.trim();
    return trimmedName.length > 0 ? trimmedName : null;
  }

  private normalizeCourseId(courseId?: string | null): string | null {
    if (typeof courseId !== 'string') {
      return null;
    }

    const trimmedCourseId = courseId.trim();
    return trimmedCourseId.length > 0 ? trimmedCourseId : null;
  }

  private findDuplicateStudentCodes(studentCodes: string[]): string[] {
    const seen = new Set<string>();
    const duplicates = new Set<string>();

    for (const studentCode of studentCodes) {
      if (seen.has(studentCode)) {
        duplicates.add(studentCode);
      } else {
        seen.add(studentCode);
      }
    }

    return Array.from(duplicates).sort();
  }

  private toStudentItem(student: StudentWithCourse): StudentItem {
    return {
      id: student.id,
      organizationId: student.organizationId,
      courseId: student.courseId ?? null,
      studentCode: student.studentCode,
      firstName: student.firstName,
      lastName: student.lastName ?? null,
      fullName: [student.firstName, student.lastName].filter(Boolean).join(' '),
      course: student.course
        ? {
            id: student.course.id,
            name: student.course.name,
            code: student.course.code,
          }
        : null,
      createdAt: student.createdAt.toISOString(),
      updatedAt: student.updatedAt.toISOString(),
    };
  }

  private handleStudentConflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'Ya existe un estudiante con ese código.',
      );
    }

    throw error;
  }
}

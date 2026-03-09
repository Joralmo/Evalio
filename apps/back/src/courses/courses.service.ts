import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Course } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import type {
  CourseItem,
  CourseListResponse,
  CourseResponse,
} from './courses.types';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    organizationId: string,
    createCourseDto: CreateCourseDto,
  ): Promise<CourseResponse> {
    try {
      const course = await this.prisma.course.create({
        data: {
          organizationId,
          name: createCourseDto.name.trim(),
          code: this.normalizeCode(createCourseDto.code),
        },
      });

      return {
        message: 'Curso creado correctamente.',
        data: this.toCourseItem(course),
      };
    } catch (error) {
      this.handleCourseConflict(error);
    }
  }

  async findAll(organizationId: string): Promise<CourseListResponse> {
    const courses = await this.prisma.course.findMany({
      where: { organizationId },
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
    });

    return {
      message: 'Cursos cargados correctamente.',
      data: courses.map((course) => this.toCourseItem(course)),
      meta: {
        total: courses.length,
      },
    };
  }

  async findOne(
    organizationId: string,
    courseId: string,
  ): Promise<CourseResponse> {
    const course = await this.findOwnedCourseOrThrow(organizationId, courseId);

    return {
      message: 'Curso cargado correctamente.',
      data: this.toCourseItem(course),
    };
  }

  async update(
    organizationId: string,
    courseId: string,
    updateCourseDto: UpdateCourseDto,
  ): Promise<CourseResponse> {
    if (
      updateCourseDto.name === undefined &&
      updateCourseDto.code === undefined
    ) {
      throw new BadRequestException(
        'Debes cambiar al menos un dato del curso.',
      );
    }

    await this.findOwnedCourseOrThrow(organizationId, courseId);

    const data: Prisma.CourseUpdateInput = {};

    if (updateCourseDto.name !== undefined) {
      data.name = updateCourseDto.name.trim();
    }

    if (updateCourseDto.code !== undefined) {
      data.code = this.normalizeCode(updateCourseDto.code);
    }

    try {
      const course = await this.prisma.course.update({
        where: { id: courseId },
        data,
      });

      return {
        message: 'Curso actualizado correctamente.',
        data: this.toCourseItem(course),
      };
    } catch (error) {
      this.handleCourseConflict(error);
    }
  }

  private async findOwnedCourseOrThrow(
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
      throw new NotFoundException('No encontramos el curso solicitado.');
    }

    return course;
  }

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase();
  }

  private toCourseItem(course: Course): CourseItem {
    return {
      id: course.id,
      organizationId: course.organizationId,
      name: course.name,
      code: course.code,
      createdAt: course.createdAt.toISOString(),
      updatedAt: course.updatedAt.toISOString(),
    };
  }

  private handleCourseConflict(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'Ya existe un curso con ese código.',
      );
    }

    throw error;
  }
}

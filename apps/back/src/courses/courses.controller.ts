import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import type { CourseListResponse, CourseResponse } from './courses.types';
import { CoursesService } from './courses.service';

@UseGuards(JwtAuthGuard)
@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createCourseDto: CreateCourseDto,
  ): Promise<CourseResponse> {
    return this.coursesService.create(user.organizationId, createCourseDto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser): Promise<CourseListResponse> {
    return this.coursesService.findAll(user.organizationId);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<CourseResponse> {
    return this.coursesService.findOne(user.organizationId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateCourseDto: UpdateCourseDto,
  ): Promise<CourseResponse> {
    return this.coursesService.update(user.organizationId, id, updateCourseDto);
  }
}

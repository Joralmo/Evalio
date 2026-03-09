import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateStudentDto } from './dto/create-student.dto';
import { ImportStudentsFromExcelDto } from './dto/import-students-from-excel.dto';
import { QueryStudentsDto } from './dto/query-students.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import type {
  StudentImportResponse,
  StudentListResponse,
  StudentResponse,
} from './students.types';
import { StudentsService } from './students.service';

@UseGuards(JwtAuthGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createStudentDto: CreateStudentDto,
  ): Promise<StudentResponse> {
    return this.studentsService.create(user.organizationId, createStudentDto);
  }

  @Post('import/excel')
  importFromExcel(
    @CurrentUser() user: AuthenticatedUser,
    @Body() importDto: ImportStudentsFromExcelDto,
  ): Promise<StudentImportResponse> {
    return this.studentsService.importFromExcel(user.organizationId, importDto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryStudentsDto,
  ): Promise<StudentListResponse> {
    return this.studentsService.findAll(user.organizationId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<StudentResponse> {
    return this.studentsService.findOne(user.organizationId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateStudentDto: UpdateStudentDto,
  ): Promise<StudentResponse> {
    return this.studentsService.update(
      user.organizationId,
      id,
      updateStudentDto,
    );
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<{ message: string }> {
    return this.studentsService.remove(user.organizationId, id);
  }
}

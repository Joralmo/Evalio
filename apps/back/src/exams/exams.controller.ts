import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  Put,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateExamDto } from './dto/create-exam.dto';
import { UpsertExamAnswerKeyDto } from './dto/upsert-exam-answer-key.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import type {
  ExamAnswerKeyResponse,
  ExamSheetGenerationResponse,
  ExamSheetListResponse,
  ExamListResponse,
  ExamResponse,
} from './exams.types';
import { ExamsService } from './exams.service';

@UseGuards(JwtAuthGuard)
@Controller('exams')
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createExamDto: CreateExamDto,
  ): Promise<ExamResponse> {
    return this.examsService.create(
      user.organizationId,
      user.id,
      createExamDto,
    );
  }

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser): Promise<ExamListResponse> {
    return this.examsService.findAll(user.organizationId);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ExamResponse> {
    return this.examsService.findOne(user.organizationId, id);
  }

  @Put(':id/answer-key')
  upsertAnswerKey(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() upsertExamAnswerKeyDto: UpsertExamAnswerKeyDto,
  ): Promise<ExamAnswerKeyResponse> {
    return this.examsService.upsertAnswerKey(
      user.organizationId,
      id,
      upsertExamAnswerKeyDto,
    );
  }

  @Get(':id/answer-key')
  getAnswerKey(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ExamAnswerKeyResponse> {
    return this.examsService.getAnswerKey(user.organizationId, id);
  }

  @Post(':id/generate-sheets')
  generateSheets(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ExamSheetGenerationResponse> {
    return this.examsService.generateSheets(user.organizationId, id);
  }

  @Get(':id/sheets')
  listSheets(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ExamSheetListResponse> {
    return this.examsService.listSheets(user.organizationId, id);
  }

  @Get(':id/sheets/pdf')
  async downloadSheetsPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
    @Query('sheetIdentifierFormat') sheetIdentifierFormat?: 'barcode' | 'qr',
  ): Promise<StreamableFile> {
    const pdf = await this.examsService.downloadSheetsPdf(
      user.organizationId,
      id,
      sheetIdentifierFormat,
    );

    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${pdf.filename}"`,
    );

    return new StreamableFile(pdf.buffer);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() updateExamDto: UpdateExamDto,
  ): Promise<ExamResponse> {
    return this.examsService.update(user.organizationId, id, updateExamDto);
  }
}

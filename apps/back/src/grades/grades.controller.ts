import {
  Controller,
  Get,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { GradesService } from './grades.service';
import { QueryGradeResultsDto } from './dto/query-grade-results.dto';
import type { GradeResultsResponse } from './grades.types';

@UseGuards(JwtAuthGuard)
@Controller('grades')
export class GradesController {
  constructor(private readonly gradesService: GradesService) {}

  @Get('results')
  findResults(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryGradeResultsDto,
  ): Promise<GradeResultsResponse> {
    return this.gradesService.findResults(user.organizationId, query);
  }

  @Get('results/export')
  async exportResults(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryGradeResultsDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const csv = await this.gradesService.exportResultsCsv(
      user.organizationId,
      query,
    );

    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${csv.filename}"`,
    );

    return new StreamableFile(csv.buffer);
  }
}

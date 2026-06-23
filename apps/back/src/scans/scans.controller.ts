import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateScanDto } from './dto/create-scan.dto';
import { ListScansQueryDto } from './dto/list-scans-query.dto';
import { ReviewScanDto } from './dto/review-scan.dto';
import { ScansService } from './scans.service';
import type { ScanListResponse, ScanResponse } from './scans.types';
import { ReviewsService } from '../reviews/reviews.service';
import type { ReviewHistoryResponse } from '../reviews/reviews.types';

interface UploadedScanFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

@UseGuards(JwtAuthGuard)
@Controller('scans')
export class ScansController {
  constructor(
    private readonly scansService: ScansService,
    private readonly reviewsService: ReviewsService,
  ) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() listScansQueryDto: ListScansQueryDto,
  ): Promise<ScanListResponse> {
    return this.scansService.findByExam(
      user.organizationId,
      listScansQueryDto.examId,
    );
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ScanResponse> {
    return this.scansService.findOne(user.organizationId, id);
  }

  @Get(':id/image')
  async findImage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const image = await this.scansService.findImage(user.organizationId, id);

    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Type', image.mimeType);
    response.setHeader(
      'Content-Disposition',
      `inline; filename="${sanitizeHeaderFilename(image.fileName)}"`,
    );
    response.send(image.buffer);
  }

  @Get(':id/review-history')
  findReviewHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ReviewHistoryResponse> {
    return this.reviewsService.findByScan(user.organizationId, id);
  }

  @Post(':id/review')
  review(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() reviewScanDto: ReviewScanDto,
  ): Promise<ScanResponse> {
    return this.scansService.review(
      user.organizationId,
      user.id,
      id,
      reviewScanDto,
    );
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: 20 * 1024 * 1024,
      },
    }),
  )
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() createScanDto: CreateScanDto,
    @UploadedFile() uploadedFile?: UploadedScanFile,
  ): Promise<ScanResponse> {
    if (!uploadedFile) {
      throw new BadRequestException('Debes adjuntar una imagen.');
    }

    return this.scansService.create(
      user.organizationId,
      user.id,
      createScanDto,
      uploadedFile,
    );
  }
}

function sanitizeHeaderFilename(fileName: string): string {
  return fileName.replace(/["\r\n]/g, '_');
}

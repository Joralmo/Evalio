import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { AnswerOption, ScanAnswerStatus } from '@prisma/client';

export class ReviewScanAnswerDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  questionNumber!: number;

  @IsOptional()
  @IsEnum(AnswerOption)
  markedOption?: AnswerOption;

  @IsOptional()
  @IsEnum(ScanAnswerStatus)
  status?: ScanAnswerStatus;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  confidence?: number;
}

export class ReviewScanDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  examSheetId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  studentId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReviewScanAnswerDto)
  answers!: ReviewScanAnswerDto[];

  @IsOptional()
  @IsISO8601()
  reviewedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

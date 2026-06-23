import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  IsDefined,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ExamStatus, ExamTemplateType, ExamType } from '@prisma/client';
import { ExamSessionConfigDto } from './exam-session-config.dto';

const trimString = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateExamDto {
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  totalQuestions?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  optionsCount?: number;

  @IsOptional()
  @IsEnum(ExamType)
  type?: ExamType;

  @IsOptional()
  @IsEnum(ExamTemplateType)
  templateType?: ExamTemplateType;

  @IsOptional()
  @ValidateNested()
  @Type(() => ExamSessionConfigDto)
  sessionConfig?: ExamSessionConfigDto;

  @IsDefined()
  @IsEnum(ExamStatus)
  status!: ExamStatus;

  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  courseId!: string;
}

import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ExamStatus } from '@prisma/client';

const trimString = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateExamDto {
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsInt()
  @IsIn([20, 30, 50])
  totalQuestions!: number;

  @IsInt()
  @IsIn([4, 5])
  optionsCount!: number;

  @IsEnum(ExamStatus)
  status!: ExamStatus;

  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  courseId!: string;
}

import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AnswerOption } from '@prisma/client';

const trimString = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ExamSessionSectionDto {
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  subjectCode!: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  questionCount!: number;

  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(8)
  @IsEnum(AnswerOption, { each: true })
  optionLabels!: AnswerOption[];
}

export class ExamSessionDto {
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2])
  sessionNumber!: number;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ExamSessionSectionDto)
  sections!: ExamSessionSectionDto[];
}

export class ExamSessionConfigDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => ExamSessionDto)
  sessions!: ExamSessionDto[];
}

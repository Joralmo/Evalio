import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  Min,
  ValidateNested,
} from 'class-validator';
import { AnswerOption } from '@prisma/client';

export class ExamAnswerKeyEntryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  questionNumber!: number;

  @IsEnum(AnswerOption)
  correctOption!: AnswerOption;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  scoreWeight!: number;
}

export class UpsertExamAnswerKeyDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ExamAnswerKeyEntryDto)
  answers!: ExamAnswerKeyEntryDto[];
}

import { Transform, type TransformFnParams } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trimString = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

const normalizeStudentCode = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const normalizeNullableString = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : null;
};

export class UpdateStudentDto {
  @IsOptional()
  @Transform(normalizeStudentCode)
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Z0-9_-]+$/, {
    message:
      'studentCode must contain only uppercase letters, numbers, hyphens or underscores.',
  })
  studentCode?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  firstName?: string;

  @IsOptional()
  @Transform(normalizeNullableString)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  lastName?: string | null;

  @IsOptional()
  @Transform(normalizeNullableString)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  courseId?: string | null;
}

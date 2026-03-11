import {
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateScanDto {
  @IsString()
  @MinLength(1)
  examId!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(120)
  clientScanId!: string;

  @IsOptional()
  @IsISO8601()
  scannedAt?: string;

  @IsOptional()
  @IsISO8601()
  capturedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deviceInfo?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  examSheetId?: string;
}

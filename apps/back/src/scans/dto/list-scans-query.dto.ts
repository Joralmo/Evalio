import { IsString, MinLength, IsOptional } from 'class-validator';

export class ListScansQueryDto {
  @IsString()
  @MinLength(1)
  @IsOptional()
  examId?: string;
}

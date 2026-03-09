import { IsString, MinLength } from 'class-validator';

export class ListScansQueryDto {
  @IsString()
  @MinLength(1)
  examId!: string;
}

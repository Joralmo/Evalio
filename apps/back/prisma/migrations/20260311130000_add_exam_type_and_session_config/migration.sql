ALTER TYPE "AnswerOption" ADD VALUE IF NOT EXISTS 'F';
ALTER TYPE "AnswerOption" ADD VALUE IF NOT EXISTS 'G';
ALTER TYPE "AnswerOption" ADD VALUE IF NOT EXISTS 'H';

CREATE TYPE "ExamType" AS ENUM ('STANDARD', 'SIMULACRO_ICFES');
CREATE TYPE "ExamTemplateType" AS ENUM (
  'STANDARD_V1',
  'SIMULACRO_ICFES_V1'
);

ALTER TABLE "Exam"
ADD COLUMN "type" "ExamType" NOT NULL DEFAULT 'STANDARD',
ADD COLUMN "templateType" "ExamTemplateType" NOT NULL DEFAULT 'STANDARD_V1',
ADD COLUMN "sessionConfig" JSONB;

CREATE INDEX "Exam_type_idx" ON "Exam"("type");
CREATE INDEX "Exam_templateType_idx" ON "Exam"("templateType");

-- DropForeignKey
ALTER TABLE "Scan" DROP CONSTRAINT "Scan_examSheetId_fkey";

-- AlterTable
ALTER TABLE "Scan" ADD COLUMN     "clientScanId" TEXT,
ADD COLUMN     "examId" TEXT,
ADD COLUMN     "fileSizeBytes" INTEGER,
ADD COLUMN     "originalFileName" TEXT,
ADD COLUMN     "originalMimeType" TEXT,
ALTER COLUMN "examSheetId" DROP NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'RECEIVED';

-- Backfill
UPDATE "Scan" AS s
SET "examId" = es."examId"
FROM "ExamSheet" AS es
WHERE s."examSheetId" = es."id";

-- Finalize required column
ALTER TABLE "Scan"
ALTER COLUMN "examId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Scan_clientScanId_key" ON "Scan"("clientScanId");

-- CreateIndex
CREATE INDEX "Scan_examId_idx" ON "Scan"("examId");

-- AddForeignKey
ALTER TABLE "Scan" ADD CONSTRAINT "Scan_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scan" ADD CONSTRAINT "Scan_examSheetId_fkey" FOREIGN KEY ("examSheetId") REFERENCES "ExamSheet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "Scan"
RENAME COLUMN "originalImageUrl" TO "imageUrl";

-- AlterTable
ALTER TABLE "Scan"
RENAME COLUMN "capturedAt" TO "scannedAt";

-- AlterTable
ALTER TABLE "Scan"
ADD COLUMN     "deviceInfo" TEXT,
ADD COLUMN     "scannedByUserId" TEXT;

-- CreateIndex
CREATE INDEX "Scan_scannedByUserId_idx" ON "Scan"("scannedByUserId");

-- AddForeignKey
ALTER TABLE "Scan" ADD CONSTRAINT "Scan_scannedByUserId_fkey" FOREIGN KEY ("scannedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "Pin" ADD COLUMN "graphThreadId" TEXT;

-- CreateIndex
CREATE INDEX "Pin_graphThreadId_idx" ON "Pin"("graphThreadId");

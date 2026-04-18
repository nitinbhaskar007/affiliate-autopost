ALTER TABLE "Pin" ADD COLUMN "targetTrend" TEXT;

CREATE INDEX "Pin_targetTrend_createdAt_idx" ON "Pin"("targetTrend", "createdAt");

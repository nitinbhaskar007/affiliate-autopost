import {
  PINTEREST_DAILY_WRITE_LIMIT,
  PINTEREST_RATE_LIMIT_WARNING_THRESHOLD,
} from "@/config/constants";
import { prisma } from "@/lib/prisma";

export interface PinterestWriteUsage {
  windowStart: Date;
  usedWrites: number;
  writeCap: number;
  remainingWrites: number;
  usageRatio: number;
  nearLimit: boolean;
  reachedLimit: boolean;
}

function localDayStart(now: Date): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return start;
}

export async function getPinterestWriteUsage(
  now: Date = new Date(),
): Promise<PinterestWriteUsage> {
  const windowStart = localDayStart(now);
  const usedWrites = await prisma.postHistory.count({
    where: {
      attemptedAt: {
        gte: windowStart,
      },
      OR: [{ outcome: "SUCCESS" }, { outcome: "FAILED" }],
    },
  });

  const remainingWrites = Math.max(0, PINTEREST_DAILY_WRITE_LIMIT - usedWrites);
  const usageRatio = usedWrites / PINTEREST_DAILY_WRITE_LIMIT;
  const nearLimit = usageRatio >= PINTEREST_RATE_LIMIT_WARNING_THRESHOLD;
  const reachedLimit = usedWrites >= PINTEREST_DAILY_WRITE_LIMIT;

  return {
    windowStart,
    usedWrites,
    writeCap: PINTEREST_DAILY_WRITE_LIMIT,
    remainingWrites,
    usageRatio,
    nearLimit,
    reachedLimit,
  };
}

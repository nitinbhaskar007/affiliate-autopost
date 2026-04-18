import { NextResponse } from "next/server";
import { MAX_PINS_PER_DAY } from "@/config/constants";
import { getEnv } from "@/config/env";
import { prisma } from "@/lib/prisma";
import { getPinterestWriteUsage } from "@/lib/rate-limiter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function localDayStart(): Date {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return start;
}

export async function GET() {
  const env = getEnv();
  const appDailyCap = Math.min(MAX_PINS_PER_DAY, env.MAX_PINS_PER_DAY);
  const successfulPostsToday = await prisma.postHistory.count({
    where: {
      outcome: "SUCCESS",
      attemptedAt: {
        gte: localDayStart(),
      },
    },
  });

  const pinterestWriteUsage = await getPinterestWriteUsage();

  return NextResponse.json({
    ok: true,
    appDailyCap: {
      cap: appDailyCap,
      successfulPostsToday,
      remaining: Math.max(0, appDailyCap - successfulPostsToday),
      reached: successfulPostsToday >= appDailyCap,
    },
    pinterestWriteUsage,
  });
}

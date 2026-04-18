import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AMAZON_RSS_CATEGORY_MAP,
  MAX_PINS_PER_DAY,
  MAX_POST_DELAY_MINUTES,
  MIN_POST_DELAY_MINUTES,
  type AmazonRssCategory,
} from "@/config/constants";
import { getEnv } from "@/config/env";
import { prisma } from "@/lib/prisma";
import { getPinterestWriteUsage } from "@/lib/rate-limiter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PENDING_QUEUE_BEFORE_SKIP = 20;

const querySchema = z.object({
  mode: z.enum(["auto", "generate", "publish"]).optional(),
  category: z.string().trim().min(1).optional(),
  dryRun: z.enum(["true", "false"]).optional(),
});

function isAmazonRssCategory(value: string): value is AmazonRssCategory {
  return value in AMAZON_RSS_CATEGORY_MAP;
}

function localDayStart(): Date {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return start;
}

function minutesSince(timestamp: Date): number {
  return Math.max(0, Math.floor((Date.now() - timestamp.getTime()) / (60 * 1000)));
}

function deterministicJitterMinutes(lastPublishAt: Date): number {
  const range = MAX_POST_DELAY_MINUTES - MIN_POST_DELAY_MINUTES + 1;
  const seed = Math.abs(Math.floor(lastPublishAt.getTime() / 60_000));
  return MIN_POST_DELAY_MINUTES + (seed % range);
}

function isAuthorizedCronRequest(request: Request, cronSecret?: string): boolean {
  if (!cronSecret || cronSecret.trim().length === 0) {
    return true;
  }

  const expectedBearer = `Bearer ${cronSecret}`;
  const authorization = request.headers.get("authorization");
  const directHeader = request.headers.get("x-cron-secret");

  return authorization === expectedBearer || directHeader === cronSecret;
}

async function postInternalJson(
  url: string,
  payload: unknown,
): Promise<{
  ok: boolean;
  status: number;
  body: unknown;
}> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return {
    ok: response.ok,
    status: response.status,
    body,
  };
}

async function pickLeastUsedCategory(): Promise<AmazonRssCategory> {
  const categories = Object.keys(AMAZON_RSS_CATEGORY_MAP) as AmazonRssCategory[];
  const usage = new Map<AmazonRssCategory, number>(
    categories.map((category) => [category, 0]),
  );

  const lookbackStart = new Date();
  lookbackStart.setDate(lookbackStart.getDate() - 14);

  const recentPins = await prisma.pin.findMany({
    where: {
      createdAt: {
        gte: lookbackStart,
      },
      product: {
        isNot: null,
      },
    },
    select: {
      product: {
        select: {
          category: true,
        },
      },
    },
    take: 120,
    orderBy: {
      createdAt: "desc",
    },
  });

  for (const item of recentPins) {
    const category = item.product?.category;
    if (category && isAmazonRssCategory(category)) {
      usage.set(category, (usage.get(category) ?? 0) + 1);
    }
  }

  const minUsage = Math.min(...Array.from(usage.values()));
  const leastUsed = categories.filter((category) => usage.get(category) === minUsage);
  const randomIndex = Math.floor(Math.random() * leastUsed.length);
  return leastUsed[randomIndex] ?? categories[0];
}

export async function GET(request: Request) {
  const env = getEnv();
  if (!isAuthorizedCronRequest(request, env.CRON_SECRET)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Unauthorized cron request.",
      },
      { status: 401 },
    );
  }

  const requestUrl = new URL(request.url);
  const parsed = querySchema.safeParse({
    mode: requestUrl.searchParams.get("mode") ?? undefined,
    category: requestUrl.searchParams.get("category") ?? undefined,
    dryRun: requestUrl.searchParams.get("dryRun") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid cron query parameters.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const mode = parsed.data.mode ?? "auto";
  const dryRun = parsed.data.dryRun === "true";
  const categoryParam = parsed.data.category;
  if (categoryParam && !isAmazonRssCategory(categoryParam)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid category for cron generation request.",
        allowedCategories: Object.keys(AMAZON_RSS_CATEGORY_MAP),
      },
      { status: 400 },
    );
  }

  const dailyCap = Math.min(MAX_PINS_PER_DAY, env.MAX_PINS_PER_DAY);
  const successfulPostsToday = await prisma.postHistory.count({
    where: {
      outcome: "SUCCESS",
      attemptedAt: {
        gte: localDayStart(),
      },
    },
  });
  const pinterestWriteUsage = await getPinterestWriteUsage();

  const approvedPin = await prisma.pin.findFirst({
    where: {
      status: "APPROVED",
    },
    orderBy: {
      approvedAt: "asc",
    },
    select: {
      id: true,
      approvedAt: true,
      boardId: true,
      targetTrend: true,
    },
  });

  const pendingQueueSize = await prisma.pin.count({
    where: {
      status: "PENDING_APPROVAL",
    },
  });

  const latestSuccess = await prisma.postHistory.findFirst({
    where: {
      outcome: "SUCCESS",
    },
    orderBy: {
      attemptedAt: "desc",
    },
    select: {
      attemptedAt: true,
    },
  });

  const jitterRequiredMinutes = latestSuccess
    ? deterministicJitterMinutes(latestSuccess.attemptedAt)
    : MIN_POST_DELAY_MINUTES;
  const minutesSinceLastPublish = latestSuccess
    ? minutesSince(latestSuccess.attemptedAt)
    : null;
  const canPublishByTime =
    minutesSinceLastPublish === null ||
    minutesSinceLastPublish >= jitterRequiredMinutes;
  const hasDailyCapacity = successfulPostsToday < dailyCap;
  const hasWriteCapacity = !pinterestWriteUsage.reachedLimit;

  if ((mode === "auto" || mode === "publish") && approvedPin) {
    if (!hasDailyCapacity) {
      if (mode === "publish") {
        return NextResponse.json({
          ok: true,
          action: "skip",
          reason: `Daily cap reached (${dailyCap}).`,
          rateLimit: pinterestWriteUsage,
          queue: {
            approvedPinId: approvedPin.id,
            pendingQueueSize,
          },
        });
      }
    } else if (!hasWriteCapacity) {
      if (mode === "publish") {
        return NextResponse.json({
          ok: true,
          action: "skip",
          reason: `Pinterest write cap reached (${pinterestWriteUsage.writeCap}).`,
          rateLimit: pinterestWriteUsage,
          queue: {
            approvedPinId: approvedPin.id,
            pendingQueueSize,
          },
        });
      }
    } else if (!canPublishByTime) {
      if (mode === "publish") {
        return NextResponse.json({
          ok: true,
          action: "skip",
          reason: "Jitter window has not elapsed yet.",
          jitter: {
            requiredMinutes: jitterRequiredMinutes,
            minutesSinceLastPublish,
          },
          rateLimit: pinterestWriteUsage,
          queue: {
            approvedPinId: approvedPin.id,
            pendingQueueSize,
          },
        });
      }
    } else {
      if (dryRun) {
        return NextResponse.json({
          ok: true,
          action: "publish",
          mode: "dry-run",
          publishCandidate: approvedPin.id,
          jitter: {
            requiredMinutes: jitterRequiredMinutes,
            minutesSinceLastPublish,
          },
          limits: {
            successfulPostsToday,
            dailyCap,
          },
          rateLimit: pinterestWriteUsage,
        });
      }

      const publishUrl = new URL("/api/pins/publish", env.NEXTAUTH_URL).toString();
      const publishResult = await postInternalJson(publishUrl, {
        pinId: approvedPin.id,
      });

      if (!publishResult.ok) {
        return NextResponse.json(
          {
            ok: false,
            action: "publish",
            error: "Publish cron action failed.",
            details: publishResult.body,
          },
          { status: 502 },
        );
      }

      return NextResponse.json({
        ok: true,
        action: "publish",
        pinId: approvedPin.id,
        jitter: {
          requiredMinutes: jitterRequiredMinutes,
          minutesSinceLastPublish,
        },
        limits: {
          successfulPostsToday,
          dailyCap,
        },
        rateLimit: pinterestWriteUsage,
        result: publishResult.body,
      });
    }
  }

  if (mode === "publish") {
    return NextResponse.json({
      ok: true,
      action: "skip",
      reason: "No APPROVED pin available to publish.",
      rateLimit: pinterestWriteUsage,
      queue: {
        pendingQueueSize,
      },
    });
  }

  if (pendingQueueSize >= MAX_PENDING_QUEUE_BEFORE_SKIP) {
    return NextResponse.json({
      ok: true,
      action: "skip",
      reason: `Pending queue is already at ${pendingQueueSize}. Skipping generation.`,
      threshold: MAX_PENDING_QUEUE_BEFORE_SKIP,
      rateLimit: pinterestWriteUsage,
    });
  }

  const category = categoryParam ?? (await pickLeastUsedCategory());
  if (dryRun) {
    return NextResponse.json({
      ok: true,
      action: "generate",
      mode: "dry-run",
      category,
      rateLimit: pinterestWriteUsage,
      queue: {
        pendingQueueSize,
      },
    });
  }

  const generateUrl = new URL("/api/pins/generate", env.NEXTAUTH_URL).toString();
  const generationResult = await postInternalJson(generateUrl, {
    category,
  });

  if (!generationResult.ok) {
    return NextResponse.json(
      {
        ok: false,
        action: "generate",
        error: "Generation cron action failed.",
        details: generationResult.body,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    action: "generate",
    category,
    rateLimit: pinterestWriteUsage,
    queue: {
      pendingQueueSize,
    },
    result: generationResult.body,
  });
}

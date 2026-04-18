import { NextResponse } from "next/server";
import type { PinStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const querySchema = z.object({
  windowDays: z.coerce.number().int().min(1).max(30).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

const STOP_WORDS = new Set([
  "with",
  "from",
  "this",
  "that",
  "your",
  "best",
  "ideas",
  "for",
  "and",
  "the",
  "pin",
  "home",
]);

const STATUS_ORDER: PinStatus[] = [
  "PENDING_APPROVAL",
  "APPROVED",
  "PUBLISHED",
  "REJECTED",
  "FAILED",
];

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function extractKeywords(value: string): string[] {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 4 && !STOP_WORDS.has(token));
}

function toOrderedStatusCounts(counts: Map<PinStatus, number>) {
  return STATUS_ORDER.map((status) => ({
    status,
    count: counts.get(status) ?? 0,
  }));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    windowDays: url.searchParams.get("windowDays") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid trend query parameters.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const windowDays = parsed.data.windowDays ?? 14;
  const limit = parsed.data.limit ?? 20;
  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - windowDays);

  const pins = await prisma.pin.findMany({
    where: {
      createdAt: {
        gte: windowStart,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      product: {
        select: {
          title: true,
          category: true,
          rating: true,
          priceText: true,
        },
      },
    },
    take: 200,
  });

  const statusCounts = new Map<PinStatus, number>();
  const boardCounts = new Map<string, number>();
  const templateCounts = new Map<string, number>();
  const trendCounts = new Map<string, number>();

  for (const pin of pins) {
    statusCounts.set(pin.status, (statusCounts.get(pin.status) ?? 0) + 1);
    boardCounts.set(pin.boardId, (boardCounts.get(pin.boardId) ?? 0) + 1);

    if (pin.templateName) {
      templateCounts.set(
        pin.templateName,
        (templateCounts.get(pin.templateName) ?? 0) + 1,
      );
    }

    if (pin.targetTrend) {
      const normalizedTrend = normalizeText(pin.targetTrend);
      trendCounts.set(normalizedTrend, (trendCounts.get(normalizedTrend) ?? 0) + 1);
    }

    for (const token of extractKeywords(`${pin.targetTrend ?? ""} ${pin.title}`)) {
      trendCounts.set(token, (trendCounts.get(token) ?? 0) + 1);
    }
  }

  const boardUsage = Array.from(boardCounts.entries())
    .map(([boardId, count]) => ({ boardId, count }))
    .sort((left, right) => right.count - left.count);

  const templateUsage = Array.from(templateCounts.entries())
    .map(([templateName, count]) => ({ templateName, count }))
    .sort((left, right) => right.count - left.count);

  const trendSignals = Array.from(trendCounts.entries())
    .map(([trend, count]) => ({ trend, count }))
    .filter((entry) => entry.count > 0)
    .sort((left, right) => right.count - left.count)
    .slice(0, 12);

  return NextResponse.json({
    ok: true,
    window: {
      days: windowDays,
      from: windowStart.toISOString(),
      to: new Date().toISOString(),
    },
    totals: {
      pinsScanned: pins.length,
      queueSize: statusCounts.get("PENDING_APPROVAL") ?? 0,
    },
    status: toOrderedStatusCounts(statusCounts),
    boardUsage,
    templateUsage,
    trendSignals,
    recentPins: pins.slice(0, limit).map((pin) => ({
      id: pin.id,
      title: pin.title,
      targetTrend: pin.targetTrend,
      boardId: pin.boardId,
      templateName: pin.templateName,
      status: pin.status,
      createdAt: pin.createdAt,
      approvedAt: pin.approvedAt,
      publishedAt: pin.publishedAt,
      product: pin.product,
    })),
  });
}

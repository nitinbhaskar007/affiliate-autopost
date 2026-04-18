import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  BOARD_DIVERSITY_LOOKBACK,
  MAX_PINS_PER_DAY,
  MIN_BOARDS_ROTATION,
} from "@/config/constants";
import { getEnv } from "@/config/env";
import { hasValidHttpUrl } from "@/lib/amazon-rss";
import { injectDisclosure } from "@/lib/disclosure";
import {
  AppError,
  ConfigurationError,
  PinterestApiError,
  RequestValidationError,
} from "@/lib/errors";
import { createPin } from "@/lib/pinterest-client";
import { prisma } from "@/lib/prisma";
import { getPinterestWriteUsage } from "@/lib/rate-limiter";

export const runtime = "nodejs";

const publishSchema = z
  .object({
    pinId: z.string().trim().min(1),
    dryRun: z.boolean().optional(),
  })
  .strict();

type ImageMimeType = "image/png" | "image/jpeg" | "image/webp";

type PublishMedia =
  | {
      imageUrl: string;
      imageBase64?: never;
      imageMimeType?: never;
      source: "url";
    }
  | {
      imageUrl?: never;
      imageBase64: string;
      imageMimeType: ImageMimeType;
      source: "base64";
      sourcePath: string;
    };

function parseBody(input: unknown): z.infer<typeof publishSchema> {
  const parsed = publishSchema.safeParse(input);
  if (!parsed.success) {
    throw new RequestValidationError("Invalid publish request payload.");
  }

  return parsed.data;
}

function inferImageMimeType(filePath: string): ImageMimeType {
  const extension = path.extname(filePath).toLowerCase();

  if (extension === ".jpg" || extension === ".jpeg") {
    return "image/jpeg";
  }

  if (extension === ".webp") {
    return "image/webp";
  }

  return "image/png";
}

async function resolvePublishMedia({
  imagePath,
  fallbackImageUrl,
}: {
  imagePath: string | null;
  fallbackImageUrl: string | null;
}): Promise<PublishMedia> {
  if (imagePath && hasValidHttpUrl(imagePath)) {
    return {
      source: "url",
      imageUrl: imagePath,
    };
  }

  if (imagePath) {
    const absolutePath = path.isAbsolute(imagePath)
      ? imagePath
      : path.resolve(process.cwd(), imagePath);

    try {
      const fileBuffer = await readFile(absolutePath);
      return {
        source: "base64",
        imageBase64: fileBuffer.toString("base64"),
        imageMimeType: inferImageMimeType(absolutePath),
        sourcePath: absolutePath,
      };
    } catch {
      // Fall through to product image fallback.
    }
  }

  if (hasValidHttpUrl(fallbackImageUrl)) {
    return {
      source: "url",
      imageUrl: fallbackImageUrl,
    };
  }

  throw new ConfigurationError(
    "No publishable pin image found. Provide a valid local imagePath or product imageUrl.",
  );
}

function localDayStart(): Date {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return start;
}

interface RecentPublishSnapshot {
  lastPublishedTemplateName: string | null;
  recentBoardIds: string[];
}

async function getRecentPublishSnapshot(
  pinId: string,
): Promise<RecentPublishSnapshot> {
  const recentPublishedPins = await prisma.pin.findMany({
    where: {
      status: "PUBLISHED",
      NOT: {
        id: pinId,
      },
    },
    orderBy: {
      publishedAt: "desc",
    },
    take: BOARD_DIVERSITY_LOOKBACK,
    select: {
      boardId: true,
      templateName: true,
    },
  });

  return {
    lastPublishedTemplateName: recentPublishedPins[0]?.templateName ?? null,
    recentBoardIds: recentPublishedPins.map((item) => item.boardId),
  };
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/pins/publish",
    method: "POST",
    body: {
      pinId: "pin_record_id",
      dryRun: false,
    },
    behavior:
      "Publishes an APPROVED pin to Pinterest and logs the outcome to PostHistory.",
  });
}

export async function POST(request: Request) {
  try {
    const payload = parseBody(await request.json().catch(() => ({})));
    const env = getEnv();

    const pin = await prisma.pin.findUnique({
      where: {
        id: payload.pinId,
      },
      include: {
        product: {
          select: {
            imageUrl: true,
            title: true,
          },
        },
      },
    });

    if (!pin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Pin not found.",
        },
        { status: 404 },
      );
    }

    if (pin.status !== "APPROVED") {
      return NextResponse.json(
        {
          ok: false,
          error: `Pin status must be APPROVED before publish. Current status: ${pin.status}.`,
        },
        { status: 409 },
      );
    }

    const recentPublishSnapshot = await getRecentPublishSnapshot(pin.id);
    if (
      pin.templateName &&
      recentPublishSnapshot.lastPublishedTemplateName &&
      pin.templateName === recentPublishSnapshot.lastPublishedTemplateName
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Template repetition guard blocked publish. Adjust template to avoid consecutive identical layouts.",
          details: {
            templateName: pin.templateName,
          },
        },
        { status: 409 },
      );
    }
    const projectedBoardDiversity = new Set([
      pin.boardId,
      ...recentPublishSnapshot.recentBoardIds,
    ]).size;
    const boardDiversityAtRisk =
      recentPublishSnapshot.recentBoardIds.length >= MIN_BOARDS_ROTATION - 1 &&
      projectedBoardDiversity < MIN_BOARDS_ROTATION;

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

    if (successfulPostsToday >= dailyCap) {
      return NextResponse.json(
        {
          ok: false,
          error: `Daily publish cap reached (${dailyCap}).`,
          details: {
            successfulPostsToday,
            pinterestWriteUsage,
          },
        },
        { status: 429 },
      );
    }

    if (pinterestWriteUsage.reachedLimit) {
      return NextResponse.json(
        {
          ok: false,
          error: `Pinterest daily write cap reached (${pinterestWriteUsage.writeCap}).`,
          details: {
            pinterestWriteUsage,
          },
        },
        { status: 429 },
      );
    }

    const finalDescription = injectDisclosure(pin.description);
    const media = await resolvePublishMedia({
      imagePath: pin.imagePath,
      fallbackImageUrl: pin.product?.imageUrl ?? null,
    });

    if (payload.dryRun) {
      return NextResponse.json({
        ok: true,
        mode: "dry-run",
        message: "Publish payload validated without calling Pinterest.",
        publishPreview: {
          pinId: pin.id,
          boardId: pin.boardId,
          title: pin.title,
          description: finalDescription,
          link: pin.link,
          mediaSource: media.source,
          mediaDetails:
            media.source === "base64"
              ? {
                  sourcePath: media.sourcePath,
                  mimeType: media.imageMimeType,
                  byteLength: media.imageBase64.length,
                }
              : {
                  imageUrl: media.imageUrl,
                },
        },
        complianceWarnings: boardDiversityAtRisk
          ? [
              `Board diversity is below target (${projectedBoardDiversity}/${MIN_BOARDS_ROTATION}) in the recent publish window.`,
            ]
          : [],
        rateLimit: pinterestWriteUsage,
      });
    }

    let publishResult: Awaited<ReturnType<typeof createPin>>;
    try {
      publishResult = await createPin({
        title: pin.title,
        description: finalDescription,
        affiliateLink: pin.link,
        boardId: pin.boardId,
        altText: pin.product?.title
          ? `${pin.product.title} affiliate product pin`
          : "Affiliate product pin",
        ...(media.source === "base64"
          ? {
              imageBase64: media.imageBase64,
              imageMimeType: media.imageMimeType,
            }
          : {
              imageUrl: media.imageUrl,
            }),
      });
    } catch (error) {
      if (error instanceof PinterestApiError) {
        await prisma.$transaction(async (tx) => {
          await tx.pin.update({
            where: {
              id: pin.id,
            },
            data: {
              status: "FAILED",
            },
          });

          await tx.postHistory.create({
            data: {
              pinId: pin.id,
              productId: pin.productId ?? undefined,
              boardId: pin.boardId,
              outcome: "FAILED",
              statusCode: error.status,
              message: error.details.slice(0, 1500),
            },
          });
        });
      }

      throw error;
    }

    const updatedPin = await prisma.$transaction(async (tx) => {
      const nextPin = await tx.pin.update({
        where: {
          id: pin.id,
        },
        data: {
          pinterestPinId: publishResult.id,
          description: finalDescription,
          status: "PUBLISHED",
          publishedAt: new Date(),
        },
      });

      await tx.postHistory.create({
        data: {
          pinId: pin.id,
          productId: pin.productId ?? undefined,
          boardId: pin.boardId,
          outcome: "SUCCESS",
          statusCode: 201,
          message: `Published to Pinterest as ${publishResult.id}.`,
        },
      });

      return nextPin;
    });
    const updatedPinterestWriteUsage = await getPinterestWriteUsage();

    const complianceWarnings: string[] = [];
    if (!env.AMAZON_SITE_LIST_CONFIRMED) {
      complianceWarnings.push(
        "AMAZON_SITE_LIST_CONFIRMED is false. Register Pinterest profile URL in Amazon Associates site list.",
      );
    }
    if (boardDiversityAtRisk) {
      complianceWarnings.push(
        `Board diversity is below target (${projectedBoardDiversity}/${MIN_BOARDS_ROTATION}) in the recent publish window.`,
      );
    }
    if (updatedPinterestWriteUsage.nearLimit) {
      complianceWarnings.push(
        `Pinterest write usage is high (${updatedPinterestWriteUsage.usedWrites}/${updatedPinterestWriteUsage.writeCap} today).`,
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: "Pin published successfully.",
        complianceWarnings,
        rateLimit: updatedPinterestWriteUsage,
        pin: updatedPin,
        pinterest: publishResult,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof RequestValidationError) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message,
        },
        { status: 400 },
      );
    }

    if (error instanceof PinterestApiError) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message,
          details: error.details,
        },
        { status: error.status },
      );
    }

    if (error instanceof ConfigurationError || error instanceof AppError) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message,
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: "Unexpected error while publishing pin.",
      },
      { status: 500 },
    );
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AMAZON_RSS_CATEGORY_MAP,
  DEFAULT_AMAZON_RSS_CATEGORY,
  DEFAULT_PRODUCTS_LIMIT,
  MIN_BOARDS_ROTATION,
  MAX_AGENT_RETRIES,
  MAX_PRODUCTS_PER_REQUEST,
} from "@/config/constants";
import { runPinGenerationGraph } from "@/agents/graph";
import type { AgentState, SelectedProduct } from "@/agents/state";
import { getEnv } from "@/config/env";
import {
  AmazonRssError,
  AppError,
  ConfigurationError,
  RequestValidationError,
} from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const categoryEnumValues = [
  "electronics",
  "home_kitchen",
  "beauty",
  "office_products",
  "furniture",
  "sports",
] as const;

const requestSchema = z
  .object({
    category: z.enum(categoryEnumValues).optional(),
    targetTrend: z.string().trim().min(3).max(120).optional(),
    boardId: z.string().trim().min(1).optional(),
  })
  .strict();

function titleFromCategory(category: string): string {
  return category
    .replaceAll("_", " ")
    .split(" ")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function parseRequestBody(input: unknown): z.infer<typeof requestSchema> {
  if (input === null || input === undefined || input === "") {
    return {};
  }

  const result = requestSchema.safeParse(input);
  if (result.success) {
    return result.data;
  }

  throw new RequestValidationError(
    "Invalid request payload for /api/pins/generate.",
  );
}

async function upsertSelectedProduct(product: SelectedProduct): Promise<string> {
  const env = getEnv();

  const persisted = await prisma.product.upsert({
    where: { asin: product.asin },
    update: {
      title: product.title,
      category: product.category,
      marketplace: env.AMAZON_MARKETPLACE,
      affiliateLink: product.affiliateLink,
      imageUrl: product.imageUrl,
      rating: product.rating,
      priceText: product.price,
      primeEligible: product.isPrimeEligible,
      source: "amazon_rss",
    },
    create: {
      asin: product.asin,
      title: product.title,
      category: product.category,
      marketplace: env.AMAZON_MARKETPLACE,
      affiliateLink: product.affiliateLink,
      imageUrl: product.imageUrl,
      rating: product.rating,
      priceText: product.price,
      primeEligible: product.isPrimeEligible,
      source: "amazon_rss",
    },
  });

  return persisted.id;
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/pins/generate",
    method: "POST",
    body: {
      category: "electronics",
      targetTrend: "Ergonomic Work From Home Setup",
      boardId: "optional_board_override",
    },
    behavior:
      "Creates a PENDING_APPROVAL pin draft with copy + rendered image. No Pinterest publishing occurs in this route.",
  });
}

export async function POST(request: Request) {
  try {
    const payload = parseRequestBody(await request.json().catch(() => ({})));
    const env = getEnv();
    const category = payload.category ?? DEFAULT_AMAZON_RSS_CATEGORY;
    const categoryId = AMAZON_RSS_CATEGORY_MAP[category];
    const trend = payload.targetTrend ?? `${titleFromCategory(category)} Ideas`;
    const boardIds = env.PINTEREST_BOARD_IDS;

    if (!categoryId) {
      throw new ConfigurationError(`Category mapping is missing for "${category}".`);
    }

    if (boardIds.length === 0) {
      throw new ConfigurationError(
        "PINTEREST_BOARD_IDS must include at least one board ID.",
      );
    }

    if (new Set(boardIds).size < MIN_BOARDS_ROTATION) {
      throw new ConfigurationError(
        `PINTEREST_BOARD_IDS must contain at least ${MIN_BOARDS_ROTATION} unique boards for safe rotation.`,
      );
    }

    if (payload.boardId && !boardIds.includes(payload.boardId)) {
      throw new ConfigurationError(
        "Provided boardId must be included in PINTEREST_BOARD_IDS.",
      );
    }

    const recentPins = await prisma.pin.findMany({
      select: {
        boardId: true,
        templateName: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 30,
    });

    const initialState: AgentState = {
      targetTrend: trend,
      trendSource: "amazon_rss",
      trendsTried: [],
      category,
      categoryId,
      boardOptions: boardIds,
      recentBoardIds: recentPins.map((pin) => pin.boardId),
      previousTemplateName:
        recentPins.find((pin) => pin.templateName)?.templateName ?? null,
      requestedBoardId: payload.boardId ?? null,
      productFetchLimit: Math.min(DEFAULT_PRODUCTS_LIMIT * 3, MAX_PRODUCTS_PER_REQUEST),
      productOptions: [],
      selectedProduct: null,
      pinCopy: null,
      templateName: null,
      imagePath: null,
      targetBoardId: payload.boardId ?? "",
      retryCount: 0,
      status: "trend_found",
      error: null,
    };

    const graphRun = await runPinGenerationGraph(initialState);
    const finalState = graphRun.state;

    if (!finalState.selectedProduct || !finalState.pinCopy) {
      return NextResponse.json(
        {
          ok: false,
          error: "No quality product matched the current filters.",
          details: {
            trendsTried: finalState.trendsTried,
            retryCount: finalState.retryCount,
            maxRetries: MAX_AGENT_RETRIES,
            category,
            categoryId,
            graphThreadId: graphRun.threadId,
            graphInterrupted: graphRun.interrupted,
          },
        },
        { status: 404 },
      );
    }

    if (!finalState.imagePath || !finalState.templateName) {
      throw new AppError(
        "Pin generation graph did not produce imagePath/templateName.",
      );
    }

    const productId = await upsertSelectedProduct(finalState.selectedProduct);

    const pinRecord = await prisma.pin.create({
      data: {
        graphThreadId: graphRun.threadId,
        boardId: finalState.targetBoardId,
        targetTrend: finalState.targetTrend,
        templateName: finalState.templateName,
        title: finalState.pinCopy.title,
        description: finalState.pinCopy.description,
        link: finalState.selectedProduct.affiliateLink,
        imagePath: finalState.imagePath,
        status: "PENDING_APPROVAL",
        productId,
      },
    });

    const complianceWarnings: string[] = [];
    if (!graphRun.interrupted) {
      complianceWarnings.push(
        "Graph did not emit an approval interrupt. Verify checkpointer and approval gate configuration.",
      );
    }

    if (graphRun.checkpoint.warning) {
      complianceWarnings.push(graphRun.checkpoint.warning);
    }

    if (!env.AMAZON_SITE_LIST_CONFIRMED) {
      complianceWarnings.push(
        "AMAZON_SITE_LIST_CONFIRMED is false. Add your Pinterest profile URL to Amazon Associates site list before publishing.",
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: "Pin draft generated and saved for approval.",
        status: finalState.status,
        complianceWarnings,
        draft: {
          id: pinRecord.id,
          graphThreadId: pinRecord.graphThreadId,
          boardId: pinRecord.boardId,
          targetTrend: pinRecord.targetTrend,
          templateName: finalState.templateName,
          title: pinRecord.title,
          description: pinRecord.description,
          imagePath: pinRecord.imagePath,
          link: pinRecord.link,
          createdAt: pinRecord.createdAt,
        },
        graph: {
          threadId: graphRun.threadId,
          interrupted: graphRun.interrupted,
          interruptPayload: graphRun.interruptPayload,
          checkpoint: graphRun.checkpoint,
        },
        source: {
          category,
          categoryId,
          trend: finalState.targetTrend,
          product: {
            asin: finalState.selectedProduct.asin,
            title: finalState.selectedProduct.title,
            price: finalState.selectedProduct.price,
            rating: finalState.selectedProduct.rating,
            imageUrl: finalState.selectedProduct.imageUrl,
            affiliateLink: finalState.selectedProduct.affiliateLink,
          },
        },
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

    if (
      error instanceof ConfigurationError ||
      error instanceof AmazonRssError ||
      error instanceof AppError
    ) {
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
        error: "Unexpected error while generating a pin draft.",
      },
      { status: 500 },
    );
  }
}

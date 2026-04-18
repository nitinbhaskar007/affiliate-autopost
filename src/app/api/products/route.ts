import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AMAZON_RSS_CATEGORY_MAP,
  DEFAULT_AMAZON_RSS_CATEGORY,
  DEFAULT_PRODUCTS_LIMIT,
  PRODUCT_MIN_RATING,
  MAX_PRODUCTS_PER_REQUEST,
} from "@/config/constants";
import {
  AmazonRssProduct,
  fetchBestsellers,
  hasValidHttpUrl,
  meetsProductQualityGate,
} from "@/lib/amazon-rss";
import { getEnv } from "@/config/env";
import { AmazonRssError, ConfigurationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const categories = Object.keys(AMAZON_RSS_CATEGORY_MAP) as Array<
  keyof typeof AMAZON_RSS_CATEGORY_MAP
>;

const categoryEnumValues = [
  "electronics",
  "home_kitchen",
  "beauty",
  "office_products",
  "furniture",
  "sports",
] as const;

const querySchema = z.object({
  category: z.enum(categoryEnumValues).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PRODUCTS_PER_REQUEST).optional(),
  includeUnqualified: z.enum(["true", "false"]).optional(),
  persist: z.enum(["true", "false"]).optional(),
});

function shouldPersistProducts(value: "true" | "false" | undefined): boolean {
  return value === "true";
}

function explainQuality(
  product: AmazonRssProduct,
): {
  meetsQualityGate: boolean;
  checks: {
    meetsMinRating: boolean;
    hasValidImage: boolean;
    isPrimeEligible: boolean;
  };
} {
  const hasValidImage = hasValidHttpUrl(product.imageUrl);
  const meetsMinRating =
    product.rating !== null && product.rating >= PRODUCT_MIN_RATING;
  const meetsGate = meetsProductQualityGate(product);

  return {
    meetsQualityGate: meetsGate,
    checks: {
      meetsMinRating,
      hasValidImage,
      isPrimeEligible: product.isPrimeEligible,
    },
  };
}

async function persistQualifiedProducts(products: AmazonRssProduct[]): Promise<number> {
  if (products.length === 0) {
    return 0;
  }

  const env = getEnv();

  const writeOperations = products
    .filter((product): product is AmazonRssProduct & { asin: string; imageUrl: string } => {
      return product.asin !== null && product.imageUrl !== null;
    })
    .map((product) =>
      prisma.product.upsert({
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
      }),
    );

  await prisma.$transaction(writeOperations);
  return writeOperations.length;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const parsedQuery = querySchema.safeParse({
      category: url.searchParams.get("category") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
      includeUnqualified: url.searchParams.get("includeUnqualified") ?? undefined,
      persist: url.searchParams.get("persist") ?? undefined,
    });

    if (!parsedQuery.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid query parameters.",
          details: parsedQuery.error.flatten(),
          allowedCategories: categories,
        },
        { status: 400 },
      );
    }

    const category = parsedQuery.data.category ?? DEFAULT_AMAZON_RSS_CATEGORY;
    const limit = parsedQuery.data.limit ?? DEFAULT_PRODUCTS_LIMIT;
    const includeUnqualified = parsedQuery.data.includeUnqualified === "true";
    const persist = shouldPersistProducts(parsedQuery.data.persist);
    const categoryId = AMAZON_RSS_CATEGORY_MAP[category];

    if (!categoryId) {
      throw new ConfigurationError(`Missing category mapping for ${category}.`);
    }

    const fetchedProducts = await fetchBestsellers({
      category,
      categoryId,
      limit: Math.min(limit * 3, MAX_PRODUCTS_PER_REQUEST),
    });

    const qualifiedProducts = fetchedProducts.filter(meetsProductQualityGate);
    const productsForResponse = (includeUnqualified ? fetchedProducts : qualifiedProducts)
      .slice(0, limit)
      .map((product) => ({
        ...product,
        quality: explainQuality(product),
      }));

    let persistedCount = 0;
    if (persist) {
      persistedCount = await persistQualifiedProducts(qualifiedProducts.slice(0, limit));
    }

    return NextResponse.json({
      ok: true,
      source: "amazon_rss",
      category,
      categoryId,
      filters: {
        minRating: PRODUCT_MIN_RATING,
        requiresPrime: true,
        requiresValidImage: true,
      },
      totals: {
        fetched: fetchedProducts.length,
        qualified: qualifiedProducts.length,
        returned: productsForResponse.length,
        persisted: persistedCount,
      },
      products: productsForResponse,
    });
  } catch (error) {
    if (error instanceof AmazonRssError || error instanceof ConfigurationError) {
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
        error: "Unexpected error while fetching products.",
      },
      { status: 500 },
    );
  }
}

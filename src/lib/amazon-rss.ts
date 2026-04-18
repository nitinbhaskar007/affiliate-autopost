import Parser from "rss-parser";
import {
  AMAZON_RSS_CATEGORY_MAP,
  DEFAULT_PRODUCTS_LIMIT,
  PRODUCT_MIN_RATING,
} from "@/config/constants";
import { getEnv } from "@/config/env";
import { AmazonRssError } from "@/lib/errors";

interface AmazonFeedItem {
  "content:encoded"?: string;
}

export interface AmazonRssProduct {
  asin: string | null;
  title: string;
  description: string;
  price: string | null;
  rating: number | null;
  imageUrl: string | null;
  isPrimeEligible: boolean;
  category: keyof typeof AMAZON_RSS_CATEGORY_MAP;
  sourceLink: string;
  affiliateLink: string;
}

interface FetchBestsellersOptions {
  categoryId: string;
  category: keyof typeof AMAZON_RSS_CATEGORY_MAP;
  limit?: number;
}

const parser = new Parser<Record<string, never>, AmazonFeedItem>();

const ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&nbsp;": " ",
  "&quot;": '"',
  "&#39;": "'",
};

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function decodeHtmlEntities(value: string): string {
  let decoded = value;
  for (const [encoded, raw] of Object.entries(ENTITY_MAP)) {
    decoded = decoded.split(encoded).join(raw);
  }
  return decoded;
}

function stripHtml(value: string): string {
  return normalizeWhitespace(
    decodeHtmlEntities(value.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")),
  );
}

export function hasValidHttpUrl(value: string | null): value is string {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function extractImageUrl(content: string): string | null {
  const srcMatch = content.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (srcMatch?.[1]) {
    const candidate = decodeHtmlEntities(srcMatch[1]);
    if (hasValidHttpUrl(candidate)) {
      return candidate;
    }
  }

  const directMatch = decodeHtmlEntities(content).match(
    /(https?:\/\/[^\s"'<>\)]+\.(?:jpg|jpeg|png|webp))/i,
  );

  if (directMatch?.[1] && hasValidHttpUrl(directMatch[1])) {
    return directMatch[1];
  }

  return null;
}

function extractRating(value: string): number | null {
  const ratingMatch = value.match(/([0-5](?:\.[0-9])?)\s*(?:out of 5|stars?)/i);
  if (!ratingMatch?.[1]) {
    return null;
  }

  const rating = Number.parseFloat(ratingMatch[1]);
  if (Number.isNaN(rating)) {
    return null;
  }

  return rating;
}

function extractPrice(value: string): string | null {
  const priceMatch = value.match(/(?:₹|Rs\.?)\s?([\d,]+(?:\.\d{2})?)/i);
  if (!priceMatch?.[0]) {
    return null;
  }

  return normalizeWhitespace(priceMatch[0]);
}

function extractAsin(link: string): string | null {
  const directMatch = link.match(/\/dp\/([A-Z0-9]{10})(?:[/?]|$)/i);
  if (directMatch?.[1]) {
    return directMatch[1].toUpperCase();
  }

  const asinMatch = link.match(/[?&]asin=([A-Z0-9]{10})(?:[&]|$)/i);
  if (asinMatch?.[1]) {
    return asinMatch[1].toUpperCase();
  }

  return null;
}

function appendAffiliateTag(link: string, associateTag: string): string {
  if (!link) {
    return link;
  }

  try {
    const parsed = new URL(link);
    parsed.searchParams.set("tag", associateTag);
    return parsed.toString();
  } catch {
    return link;
  }
}

function toAmazonProduct(
  item: Parser.Item & AmazonFeedItem,
  category: keyof typeof AMAZON_RSS_CATEGORY_MAP,
  associateTag: string,
): AmazonRssProduct | null {
  const title = normalizeWhitespace(item.title ?? "");
  const sourceLink = normalizeWhitespace(item.link ?? "");

  if (!title || !sourceLink) {
    return null;
  }

  const contentHtml = item["content:encoded"] ?? item.content ?? "";
  const plainDescription = stripHtml(item.contentSnippet ?? contentHtml);
  const combinedText = normalizeWhitespace(`${title} ${stripHtml(contentHtml)}`);

  return {
    asin: extractAsin(sourceLink),
    title,
    description: plainDescription,
    price: extractPrice(combinedText),
    rating: extractRating(combinedText),
    imageUrl: extractImageUrl(contentHtml),
    isPrimeEligible: /\bprime\b/i.test(combinedText),
    category,
    sourceLink,
    affiliateLink: appendAffiliateTag(sourceLink, associateTag),
  };
}

export function meetsProductQualityGate(product: AmazonRssProduct): boolean {
  return (
    product.rating !== null &&
    product.rating >= PRODUCT_MIN_RATING &&
    product.isPrimeEligible &&
    hasValidHttpUrl(product.imageUrl)
  );
}

export async function fetchBestsellers(
  options: FetchBestsellersOptions,
): Promise<AmazonRssProduct[]> {
  const env = getEnv();
  const limit = options.limit ?? DEFAULT_PRODUCTS_LIMIT;

  const feedUrl = `https://${env.AMAZON_MARKETPLACE}/gp/rss/bestsellers/${options.categoryId}`;

  try {
    const feed = await parser.parseURL(feedUrl);

    return (feed.items ?? [])
      .map((item) => toAmazonProduct(item, options.category, env.AMAZON_ASSOCIATE_TAG))
      .filter((item): item is AmazonRssProduct => item !== null)
      .slice(0, limit);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown RSS parser failure.";
    throw new AmazonRssError(`Unable to fetch Amazon RSS feed. ${reason}`);
  }
}

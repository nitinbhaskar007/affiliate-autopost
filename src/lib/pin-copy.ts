import { injectDisclosure } from "@/lib/disclosure";

export interface DraftPinCopy {
  title: string;
  description: string;
  altText: string;
}

export interface DraftPinCopyInput {
  productTitle: string;
  category: string;
  priceText: string | null;
  trend: string;
}

function toTitleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function normalizeForTitle(value: string, maxLength: number): string {
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  return `${trimmed.slice(0, maxLength - 3).trimEnd()}...`;
}

export function buildDraftPinCopy(input: DraftPinCopyInput): DraftPinCopy {
  const cleanTrend = toTitleCase(input.trend.replace(/[_-]/g, " "));
  const titleBase = normalizeForTitle(input.productTitle, 52);

  const title = normalizeForTitle(`${cleanTrend}: ${titleBase}`, 100);

  const descriptionLines = [
    `${titleBase} is a strong match for ${cleanTrend}.`,
    input.priceText ? `Current listed price: ${input.priceText}.` : null,
    "Tap to explore features, reviews, and the latest offer details.",
  ].filter((line): line is string => Boolean(line));

  const description = injectDisclosure(descriptionLines.join(" "));
  const altText = `${titleBase} product pin for ${cleanTrend} in ${input.category}.`;

  return {
    title,
    description,
    altText,
  };
}

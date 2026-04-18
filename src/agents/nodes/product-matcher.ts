import { MAX_AGENT_RETRIES } from "@/config/constants";
import {
  fetchBestsellers,
  hasValidHttpUrl,
  meetsProductQualityGate,
} from "@/lib/amazon-rss";
import type { AgentState, SelectedProduct } from "@/agents/state";

function scoreProduct(product: SelectedProduct, trendTokens: string[]): number {
  let score = 0;

  score += product.rating * 10;

  if (product.price) {
    score += 4;
  }

  if (product.isPrimeEligible) {
    score += 8;
  }

  if (hasValidHttpUrl(product.imageUrl)) {
    score += 8;
  }

  const haystack = `${product.title}`.toLowerCase();
  for (const token of trendTokens) {
    if (token.length >= 3 && haystack.includes(token)) {
      score += 3;
    }
  }

  return score;
}

function selectProduct(
  products: SelectedProduct[],
  trend: string,
): SelectedProduct | null {
  if (products.length === 0) {
    return null;
  }

  const trendTokens = trend
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const sortedProducts = [...products].sort(
    (left, right) =>
      scoreProduct(right, trendTokens) - scoreProduct(left, trendTokens),
  );

  return sortedProducts[0] ?? null;
}

function toSelectedProduct(product: {
  asin: string | null;
  title: string;
  price: string | null;
  rating: number | null;
  imageUrl: string | null;
  affiliateLink: string;
  category: AgentState["category"];
  sourceLink: string;
  isPrimeEligible: boolean;
}): SelectedProduct | null {
  if (!product.asin || product.rating === null || !hasValidHttpUrl(product.imageUrl)) {
    return null;
  }

  return {
    asin: product.asin,
    title: product.title,
    price: product.price,
    rating: product.rating,
    imageUrl: product.imageUrl,
    affiliateLink: product.affiliateLink,
    category: product.category,
    sourceLink: product.sourceLink,
    isPrimeEligible: product.isPrimeEligible,
  };
}

export async function productMatcher(
  state: AgentState,
): Promise<Partial<AgentState>> {
  const fetchedProducts = await fetchBestsellers({
    category: state.category,
    categoryId: state.categoryId,
    limit: state.productFetchLimit,
  });

  const qualityProducts = fetchedProducts.filter(meetsProductQualityGate);
  const productOptions = qualityProducts
    .map((product) => toSelectedProduct(product))
    .filter((product): product is SelectedProduct => product !== null);

  const selectedProduct = selectProduct(productOptions, state.targetTrend);
  if (selectedProduct) {
    return {
      productOptions,
      selectedProduct,
      status: "product_matched",
      error: null,
    };
  }

  const nextRetryCount = state.retryCount + 1;
  const exhaustedRetries = nextRetryCount >= MAX_AGENT_RETRIES;

  return {
    productOptions,
    selectedProduct: null,
    retryCount: nextRetryCount,
    status: exhaustedRetries ? "failed" : "trend_found",
    error: exhaustedRetries
      ? `No quality product found after ${MAX_AGENT_RETRIES} retries.`
      : null,
  };
}

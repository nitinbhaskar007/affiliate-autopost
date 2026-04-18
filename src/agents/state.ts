import { Annotation } from "@langchain/langgraph";
import type { AmazonRssCategory, PinTemplateName } from "@/config/constants";

export interface SelectedProduct {
  asin: string;
  title: string;
  price: string | null;
  rating: number;
  imageUrl: string;
  affiliateLink: string;
  category: AmazonRssCategory;
  sourceLink: string;
  isPrimeEligible: boolean;
}

export interface PinCopy {
  title: string;
  description: string;
  altText: string;
}

export type AgentStatus =
  | "trend_found"
  | "product_matched"
  | "copy_ready"
  | "image_ready"
  | "awaiting_approval"
  | "approved"
  | "published"
  | "rejected"
  | "failed";

type TrendSource = "pinterest_trends" | "amazon_rss" | "google_trends";

const replaceReducer = <T>(_left: T, right: T): T => right;

export const PinGenerationStateAnnotation = Annotation.Root({
  targetTrend: Annotation<string>({
    reducer: replaceReducer,
    default: () => "",
  }),
  trendSource: Annotation<TrendSource>({
    reducer: replaceReducer,
    default: () => "amazon_rss",
  }),
  trendsTried: Annotation<string[]>({
    reducer: replaceReducer,
    default: () => [],
  }),
  category: Annotation<AmazonRssCategory>({
    reducer: replaceReducer,
    default: () => "electronics",
  }),
  categoryId: Annotation<string>({
    reducer: replaceReducer,
    default: () => "",
  }),
  boardOptions: Annotation<string[]>({
    reducer: replaceReducer,
    default: () => [],
  }),
  recentBoardIds: Annotation<string[]>({
    reducer: replaceReducer,
    default: () => [],
  }),
  previousTemplateName: Annotation<string | null>({
    reducer: replaceReducer,
    default: () => null,
  }),
  requestedBoardId: Annotation<string | null>({
    reducer: replaceReducer,
    default: () => null,
  }),
  productFetchLimit: Annotation<number>({
    reducer: replaceReducer,
    default: () => 12,
  }),
  productOptions: Annotation<SelectedProduct[]>({
    reducer: replaceReducer,
    default: () => [],
  }),
  selectedProduct: Annotation<SelectedProduct | null>({
    reducer: replaceReducer,
    default: () => null,
  }),
  pinCopy: Annotation<PinCopy | null>({
    reducer: replaceReducer,
    default: () => null,
  }),
  templateName: Annotation<PinTemplateName | null>({
    reducer: replaceReducer,
    default: () => null,
  }),
  imagePath: Annotation<string | null>({
    reducer: replaceReducer,
    default: () => null,
  }),
  targetBoardId: Annotation<string>({
    reducer: replaceReducer,
    default: () => "",
  }),
  retryCount: Annotation<number>({
    reducer: replaceReducer,
    default: () => 0,
  }),
  status: Annotation<AgentStatus>({
    reducer: replaceReducer,
    default: () => "trend_found",
  }),
  error: Annotation<string | null>({
    reducer: replaceReducer,
    default: () => null,
  }),
});

export type AgentState = typeof PinGenerationStateAnnotation.State;

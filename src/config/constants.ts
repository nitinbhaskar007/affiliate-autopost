export const MAX_PINS_PER_DAY = 5;
export const MIN_POST_DELAY_MINUTES = 15;
export const MAX_POST_DELAY_MINUTES = 45;
export const MIN_BOARDS_ROTATION = 3;
export const MAX_AGENT_RETRIES = 3;
export const PRODUCT_MIN_RATING = 4.5;
export const MAX_PRODUCTS_PER_REQUEST = 50;
export const DEFAULT_PRODUCTS_LIMIT = 12;
export const PIN_IMAGE_WIDTH = 1000;
export const PIN_IMAGE_HEIGHT = 1500;
export const PINTEREST_DAILY_WRITE_LIMIT = 1000;
export const PINTEREST_RATE_LIMIT_WARNING_THRESHOLD = 0.9;
export const BOARD_DIVERSITY_LOOKBACK = 6;

export const APP_NAME = "pin-affiliate-agent";
export const PINTEREST_BASE_URL = "https://api.pinterest.com/v5";

export const AMAZON_RSS_CATEGORY_MAP = {
  electronics: "976419031",
  home_kitchen: "976442031",
  beauty: "1355016031",
  office_products: "2454179031",
  furniture: "976442031",
  sports: "1984443031",
} as const;

export type AmazonRssCategory = keyof typeof AMAZON_RSS_CATEGORY_MAP;

export const DEFAULT_AMAZON_RSS_CATEGORY: AmazonRssCategory = "electronics";

export const PIN_TEMPLATE_NAMES = [
  "minimal-product",
  "lifestyle-grid",
  "bold-price-hero",
] as const;

export type PinTemplateName = (typeof PIN_TEMPLATE_NAMES)[number];

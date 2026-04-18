import { z } from "zod";

const booleanFromEnv = z.preprocess((value) => {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }

    if (normalized === "false") {
      return false;
    }
  }

  if (value === undefined || value === null || value === "") {
    return false;
  }

  return value;
}, z.boolean());

const envSchema = z.object({
  PINTEREST_APP_ID: z.string().min(1),
  PINTEREST_APP_SECRET: z.string().min(1),
  PINTEREST_ACCESS_TOKEN: z.string().min(1),
  PINTEREST_BOARD_IDS: z.string().transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  ),
  AMAZON_ASSOCIATE_TAG: z
    .string()
    .regex(/-21$/, "India tags must end with -21"),
  AMAZON_MARKETPLACE: z.string().default("www.amazon.in"),
  AMAZON_CREATORS_API_KEY: z.string().optional(),
  AMAZON_CREATORS_API_SECRET: z.string().optional(),
  LLM_PROVIDER: z.enum(["azure", "anthropic"]),
  AZURE_OPENAI_API_KEY: z.string().optional(),
  AZURE_OPENAI_ENDPOINT: z.string().optional(),
  AZURE_OPENAI_DEPLOYMENT: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  NEXTAUTH_SECRET: z.string().min(1),
  NEXTAUTH_URL: z.string().url(),
  AUTH_REQUIRED: booleanFromEnv.default(false),
  PINTEREST_OAUTH_SCOPES: z
    .string()
    .default("boards:read,pins:read,pins:write,user_accounts:read"),
  PINTEREST_AUTHORIZATION_URL: z
    .string()
    .url()
    .default("https://www.pinterest.com/oauth/"),
  PINTEREST_TOKEN_URL: z
    .string()
    .url()
    .default("https://api.pinterest.com/v5/oauth/token"),
  PINTEREST_USERINFO_URL: z
    .string()
    .url()
    .default("https://api.pinterest.com/v5/user_account"),
  CRON_SECRET: z.string().optional(),
  DATABASE_URL: z.string().min(1),
  APP_ENV: z.enum(["development", "production"]).default("development"),
  MAX_PINS_PER_DAY: z.coerce.number().int().positive().default(5),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  PIN_IMAGE_OUTPUT_DIR: z.string().default("generated-pins"),
  GRAPH_CHECKPOINT_DB_PATH: z.string().default("prisma/graph-checkpoints.db"),
  AMAZON_SITE_LIST_CONFIRMED: booleanFromEnv.default(false),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  cachedEnv = envSchema.parse(process.env);
  return cachedEnv;
}

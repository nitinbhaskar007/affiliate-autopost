# AGENTS.md — Pinterest Affiliate Auto-Poster

> **Purpose:** This file is the single source of truth for any AI coding assistant (Claude, Cursor, Copilot, etc.) working on this codebase. Read this FIRST before writing or modifying any code.

---

## 1. Project Overview

**What this app does:** An automated, demand-driven pipeline that discovers trending product niches on Pinterest, finds matching products via Amazon Associates, generates high-converting vertical Pin images, and publishes them to Pinterest boards — all orchestrated by a LangGraph JS multi-agent system with a human-in-the-loop approval dashboard.

**Who built it:** Bhaskar (Nitin Bhaskar) — Full-Stack Engineer (React, Next.js, TypeScript, LangChain/LangGraph, Azure OpenAI).

**Codename:** `pin-affiliate-agent`

---

## 2. Architecture — The Demand-Driven Pipeline

```
┌─────────────────────────────────────────────────────────────────┐
│                LangGraph JS Orchestrator                         │
│                                                                 │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐  │
│  │  Trend    │───▶│ Product  │───▶│  Copy    │───▶│  Image   │  │
│  │  Spotter  │    │ Matcher  │    │  Writer  │    │ Designer │  │
│  └──────────┘    └────┬─────┘    └──────────┘    └──────────┘  │
│                       │ (conditional edge)                      │
│                       ▼                                         │
│              No quality match?                                  │
│              ───▶ Route back to Trend Spotter                   │
│              ───▶ Try next trend (max 3 retries)                │
└─────────────────────────────────────────────────────────────────┘
                           │
                           ▼
                ┌─────────────────────┐
                │  Approval Dashboard │  ◀── Human-in-the-loop
                │  (Next.js UI)       │      Approve / Reject / Edit
                └─────────────────────┘
                           │
                           ▼
                ┌─────────────────────┐
                │  Pinterest API v5   │  ◀── POST /v5/pins
                │  (Pin Publisher)    │
                └─────────────────────┘
```

### Pipeline Modes
- **Demand-Driven (Primary):** Trend Spotter identifies what Pinterest users are searching for → pipeline finds matching Amazon products → generates Pins that feed the algorithm what it wants.
- **Supply-Driven (Fallback):** Directly fetch Amazon Bestsellers / Movers & Shakers via RSS and generate Pins. Used when Creators API is unavailable or during bootstrap.

---

## 3. Tech Stack

| Layer              | Technology                                        | Notes                                                      |
|--------------------|---------------------------------------------------|------------------------------------------------------------|
| **Framework**      | Next.js 14+ (App Router)                          | Full-stack: UI + API routes in one deployment               |
| **Language**       | TypeScript (strict mode)                          | No `any` types. Zod for runtime validation                  |
| **Agent Framework**| `@langchain/langgraph` + `@langchain/core`        | StateGraph with conditional edges & retries                 |
| **LLM**           | `@langchain/openai` OR `@anthropic-ai/sdk`        | For copy generation & product curation                      |
| **Image Gen**      | Playwright (native Node.js)                      | HTML/Tailwind templates → 1000×1500 PNG                     |
| **Data Sources**   | Amazon Creators API + Amazon RSS feeds            | RSS is primary until Creators API 10-sale gate is met       |
| **Destination**    | Pinterest API v5                                  | OAuth2, `pins:write` + `boards:read` scopes                 |
| **HTTP Client**    | Native `fetch` (Node.js 18+)                     | Or `axios` for complex interceptor needs                    |
| **Auth**           | NextAuth.js                                       | Pinterest OAuth provider for token management               |
| **Database**       | Prisma + SQLite (dev) → PostgreSQL (prod)         | Track posted pins, trends, approval history                 |
| **Scheduling**     | Vercel Cron / `node-cron` / AWS EventBridge       | Cron triggers with jitter (randomized delay)                |
| **Hosting**        | Vercel (preferred) or self-hosted                 | Frontend + API routes in single deployment                  |

### Why Next.js + Node.js (Not Python)
- **One language, one runtime, one deployment** — no microservice coordination overhead.
- **Playwright was built for Node.js first** — Python is the port. Better docs, better support.
- **Amazon Creators API has an official Node.js/TypeScript SDK** — first-class support.
- **LangGraph JS** supports `StateGraph`, conditional edges, and `interrupt()` — sufficient for our 4-node agent graph.
- **Vercel** handles frontend + API routes + cron jobs — zero DevOps overhead.
- **Portfolio consistency** — Sankalpa Wellness (Next.js), NCCA (React), this project (Next.js).

---

## 4. Project Structure

```
pin-affiliate-agent/
├── src/
│   ├── app/
│   │   ├── page.tsx                        # Dashboard home
│   │   ├── layout.tsx                      # Root layout with providers
│   │   ├── approval/
│   │   │   └── page.tsx                    # Approval queue UI
│   │   ├── trends/
│   │   │   └── page.tsx                    # Trend monitoring UI
│   │   └── api/
│   │       ├── pins/
│   │       │   ├── generate/route.ts       # Trigger full agent pipeline
│   │       │   ├── publish/route.ts        # Post approved pin to Pinterest
│   │       │   └── test/route.ts           # Phase 1: hardcoded test pin
│   │       ├── products/
│   │       │   └── route.ts                # Fetch Amazon RSS / Creators API data
│   │       ├── approval/
│   │       │   └── route.ts                # GET pending / POST approve|reject
│   │       ├── auth/
│   │       │   └── [...nextauth]/route.ts  # NextAuth Pinterest OAuth
│   │       └── cron/
│   │           └── route.ts                # Vercel Cron trigger endpoint
│   ├── lib/
│   │   ├── pinterest-client.ts             # Pinterest API v5 wrapper
│   │   ├── amazon-rss.ts                   # RSS feed parser (rss-parser)
│   │   ├── amazon-creators.ts              # Creators API wrapper (Node.js SDK)
│   │   ├── designer.ts                     # Playwright screenshot engine
│   │   ├── llm.ts                          # LLM client abstraction
│   │   ├── disclosure.ts                   # FTC compliance utility
│   │   ├── jitter.ts                       # Randomized delay utility
│   │   └── rate-limiter.ts                 # Pinterest API rate limit tracker
│   ├── agents/
│   │   ├── graph.ts                        # LangGraph StateGraph definition
│   │   ├── state.ts                        # AgentState type definition
│   │   └── nodes/
│   │       ├── trend-spotter.ts            # Node 1: Trend identification
│   │       ├── product-matcher.ts          # Node 2: Amazon product search + filter
│   │       ├── copy-writer.ts              # Node 3: SEO-optimized Pin copy
│   │       └── image-designer.ts           # Node 4: Playwright render instructions
│   ├── components/
│   │   ├── PinPreview.tsx                  # Visual preview of generated Pin
│   │   ├── ApprovalQueue.tsx               # List of pending Pins with actions
│   │   └── TrendFeed.tsx                   # Current trending topics display
│   ├── hooks/
│   │   ├── useApprovalQueue.ts             # TanStack Query hook for approval data
│   │   └── useTrends.ts                    # TanStack Query hook for trends
│   └── config/
│       ├── constants.ts                    # Rate limits, caps, thresholds
│       └── env.ts                          # Zod-validated environment variables
├── templates/                              # HTML Pin templates for Playwright
│   ├── base.html                           # Shared layout (1000×1500 viewport)
│   ├── minimal-product.html                # Clean, minimal aesthetic
│   ├── lifestyle-grid.html                 # Multi-image lifestyle layout
│   ├── bold-price-hero.html                # Price-focused, bold typography
│   └── assets/
│       └── fonts/                          # Self-hosted fonts for templates
├── prisma/
│   └── schema.prisma                       # Pin, Trend, ApprovalLog, PostHistory models
├── __tests__/
│   ├── pinterest-client.test.ts
│   ├── agents.test.ts
│   ├── designer.test.ts
│   └── compliance.test.ts                  # Disclosure, image integrity, rate limits
├── scripts/
│   ├── seed-trends.ts                      # Bootstrap with manual trend data
│   └── warmup-pinterest.ts                 # Pre-automation manual pin helper
├── .env.local
├── .env.example
├── package.json
├── tsconfig.json
├── next.config.ts
├── tailwind.config.ts
├── vercel.json                             # Cron job configuration
├── AGENTS.md                               # ← YOU ARE HERE
└── README.md
```

---

## 5. Coding Conventions & Rules

### 5.1 TypeScript / Next.js
- **TypeScript strict mode** — `"strict": true` in tsconfig. No `any` types unless absolutely unavoidable.
- **Next.js App Router** — All routes use the `app/` directory convention. Server Components by default, `"use client"` only when needed.
- **Zod for runtime validation** — All API request/response boundaries, all env variables. Replaces Pydantic's role from the Python world.
- **Native `fetch`** — Use Node.js 18+ built-in fetch for HTTP calls. No `axios` unless interceptors/retry logic justifies it.
- **Async/Await everywhere** — No callback patterns. Use `Promise.all()` for parallel operations.
- **Environment variables** — All secrets via `.env.local` validated by Zod at startup. NEVER hardcode keys.
- **Error handling** — Custom error classes. Next.js `error.tsx` boundaries for UI, try/catch with typed errors in API routes.

```typescript
// config/env.ts — Zod-validated environment variables
import { z } from "zod";

const envSchema = z.object({
  PINTEREST_APP_ID: z.string().min(1),
  PINTEREST_APP_SECRET: z.string().min(1),
  PINTEREST_ACCESS_TOKEN: z.string().min(1),
  PINTEREST_BOARD_IDS: z.string().transform((s) => s.split(",")),
  AMAZON_ASSOCIATE_TAG: z.string().regex(/-21$/, "India tags must end with -21"),
  AMAZON_MARKETPLACE: z.string().default("www.amazon.in"),
  AMAZON_CREATORS_API_KEY: z.string().optional(),
  AMAZON_CREATORS_API_SECRET: z.string().optional(),
  LLM_PROVIDER: z.enum(["azure", "anthropic"]),
  DATABASE_URL: z.string().min(1),
});

export const env = envSchema.parse(process.env);
```

```typescript
// ✅ CORRECT — Pinterest client with reusable config
// lib/pinterest-client.ts
import { env } from "@/config/env";

const PINTEREST_BASE_URL = "https://api.pinterest.com/v5";

const headers = {
  Authorization: `Bearer ${env.PINTEREST_ACCESS_TOKEN}`,
  "Content-Type": "application/json",
};

export async function createPin(payload: PinRequest): Promise<PinResponse> {
  const response = await fetch(`${PINTEREST_BASE_URL}/pins`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      title: payload.title,
      description: payload.description,
      link: payload.affiliateLink,   // ← MUST be "link", NOT "dom_link"
      board_id: payload.boardId,
      media_source: {
        source_type: "image_url",
        url: payload.imageUrl,
      },
    }),
  });

  if (!response.ok) {
    throw new PinterestApiError(response.status, await response.text());
  }

  return response.json();
}

// ❌ WRONG — field name "dom_link" silently drops your affiliate URL
// body: JSON.stringify({ dom_link: payload.affiliateLink })
```

### 5.2 LangGraph JS Agent Conventions
- **State is a TypeScript interface** — Defined in `agents/state.ts`. Every node receives full state, returns only the keys it modifies.
- **Nodes are pure async functions** — `async (state: AgentState) => Partial<AgentState>`. No side effects beyond what the node is responsible for.
- **Conditional edges for quality gates** — If `productMatcher` finds no products above the quality threshold (4.5+ stars, valid image URL), route BACK to `trendSpotter` to try the next trend. Max 3 retries before graceful exit.
- **`interrupt()` for human-in-the-loop** — Before the final publish step, interrupt the graph to surface the pin for human approval via the dashboard.

```typescript
// agents/graph.ts
import { StateGraph, END } from "@langchain/langgraph";
import type { AgentState } from "./state";
import { trendSpotter } from "./nodes/trend-spotter";
import { productMatcher } from "./nodes/product-matcher";
import { copyWriter } from "./nodes/copy-writer";
import { imageDesigner } from "./nodes/image-designer";

// Conditional edge: quality gate with retry
function shouldRetryOrProceed(state: AgentState): string {
  if (!state.selectedProduct && (state.retryCount ?? 0) < 3) {
    return "retrySpotter";        // Route back to trendSpotter
  } else if (!state.selectedProduct) {
    return "exitNoMatch";         // Graceful exit after 3 retries
  } else {
    return "proceedToWriter";     // Quality product found
  }
}

const workflow = new StateGraph<AgentState>({
  channels: {
    // ... channel definitions
  },
});

workflow.addNode("spotter", trendSpotter);
workflow.addNode("matcher", productMatcher);
workflow.addNode("writer", copyWriter);
workflow.addNode("designer", imageDesigner);

workflow.setEntryPoint("spotter");
workflow.addEdge("spotter", "matcher");
workflow.addConditionalEdges("matcher", shouldRetryOrProceed, {
  retrySpotter: "spotter",
  proceedToWriter: "writer",
  exitNoMatch: END,
});
workflow.addEdge("writer", "designer");
workflow.addEdge("designer", END);

export const app = workflow.compile();
```

### 5.3 Next.js Dashboard & Components
- **React 18 + TypeScript** — Strict mode, no `any` types.
- **Tailwind CSS** — Consistent with the pin template styling approach.
- **State management** — TanStack Query (React Query) for server state, `useState`/`useReducer` for local UI state. No Redux needed for this scope.
- **Component pattern** — Functional components only. Custom hooks in `hooks/` for API calls (`useApprovalQueue`, `useTrends`).
- **Server Components** — Use by default. Only add `"use client"` for components that need interactivity (buttons, forms, real-time updates).
- **Server Actions** — Use for form submissions (approve/reject pins) instead of manual fetch calls where possible.

### 5.4 Naming Conventions
| Entity              | Convention          | Example                              |
|---------------------|---------------------|--------------------------------------|
| TypeScript files    | kebab-case          | `pinterest-client.ts`                |
| React components    | PascalCase          | `PinPreview.tsx`                     |
| React hooks         | camelCase, `use`    | `useApprovalQueue.ts`                |
| Functions           | camelCase           | `createPin()`                        |
| Interfaces/Types    | PascalCase          | `PinRequest`, `AgentState`           |
| API routes          | kebab-case dirs     | `app/api/pins/generate/route.ts`     |
| Env variables       | SCREAMING_SNAKE     | `PINTEREST_ACCESS_TOKEN`             |
| LangGraph nodes     | camelCase           | `trendSpotter`, `productMatcher`     |
| Prisma models       | PascalCase          | `Pin`, `Trend`, `ApprovalLog`        |
| Constants           | SCREAMING_SNAKE     | `MAX_PINS_PER_DAY`                   |

---

## 6. API Integration Rules

### 6.1 Pinterest API v5
- **Base URL:** `https://api.pinterest.com/v5`
- **Auth:** OAuth2 Bearer token via NextAuth.js. Scopes: `pins:write`, `boards:read`, `user_accounts:read`.
- **Pin creation endpoint:** `POST /v5/pins`
- **Critical field names:** `title`, `description`, `link` (NOT `dom_link`), `board_id`, `media_source`.
- **Rate limit:** ~1000 write calls/day. Track usage in `lib/rate-limiter.ts`.
- **Standard Access requirement (2026):** Requires a video demo of the app. Build the approval dashboard FIRST so you can record the demo showing human oversight.
- **Warm-up period:** Do NOT automate immediately on a new account. Pin manually for 1–2 weeks before enabling the automation pipeline.

```typescript
// Correct pin creation payload
const pinPayload = {
  title: "Transform Your Workspace",
  description: "Upgrade your home office with this oak monitor stand. #homedecor #ad",
  link: "https://www.amazon.in/dp/B0XYZ?tag=yourtrackingid-21",  // ← affiliate link, -21 for India
  board_id: "123456789",
  media_source: {
    source_type: "image_url",
    url: "https://your-cdn.com/generated-pins/pin-123.png",
  },
};
```

### 6.2 Amazon Associates — Creators API (⚠️ PA-API IS DEPRECATED)

> **CRITICAL (April 2026):** Amazon PA-API 5.0 is officially deprecated as of April 30, 2026, with full shutdown on May 15, 2026. **Do NOT write any code targeting PA-API.** All Amazon product data integration MUST use the **Creators API** or RSS feeds.

- **Creators API** — Amazon's replacement for PA-API. REST-based, OAuth 2.0 auth (Login with Amazon / LwA), provides the same product catalogue data with improved OffersV2 pricing.
- **Node.js/TypeScript SDK available** — Official SDK with `GetItems`, `SearchItems` operations and typed resources (`images.primary.medium`, `itemInfo.title`, `offersV2.listings.price`).
- **Auth model:** Login with Amazon (LwA) — JSON request body with credentials in payload. This is NOT the old AWS signature auth. Old PA-API keys DO NOT work. You must generate new credentials from Associates Central → Tools → Creators API.
- **Credentials are region-based** — Same credentials work across all locales in the region (e.g., all of India).
- **Access gate:** 10 qualified sales in trailing 30 days to access and maintain Creators API. If sales drop below threshold, access is temporarily suspended and auto-restores when sales resume.
- **RSS fallback (primary for MVP):** `https://www.amazon.in/gp/rss/bestsellers/{category_id}` — No API credentials required. Use `rss-parser` npm package.
- **Affiliate tag for India:** Tags end with **`-21`** (NOT `-20` which is US convention). Example: `yourtrackingid-21`.
- **Image TOS — CRITICAL:**
  - ✅ DO: Display the raw Amazon product image inside a styled HTML container.
  - ❌ DO NOT: Modify, crop, distort, remove backgrounds, or alter the product image file itself.
  - The Playwright template must use `<img src="{amazon_image_url}">` as-is inside a designed frame.

```typescript
// lib/amazon-creators.ts — Example using the Creators API Node.js SDK
import {
  GetItemsRequestContent,
  GetItemsResource,
} from "amazon-creators-api-sdk"; // Check npm for exact package name

const marketplace = "www.amazon.in";
const partnerTag = env.AMAZON_ASSOCIATE_TAG; // "yourtrackingid-21"

const itemIds = ["B0DLFMFBJW", "B0BFC7WQ6R"];
const request = new GetItemsRequestContent(partnerTag, itemIds);

const resources = [
  "images.primary.medium",
  "itemInfo.title",
  "itemInfo.features",
  "offersV2.listings.price",
  "offersV2.listings.availability",
].map((r) => GetItemsResource.constr(r));
```

```typescript
// lib/amazon-rss.ts — RSS fallback (no credentials needed)
import Parser from "rss-parser";

const parser = new Parser();

export async function fetchBestsellers(categoryId: string) {
  const feed = await parser.parseURL(
    `https://www.amazon.in/gp/rss/bestsellers/${categoryId}`
  );

  return feed.items.map((item) => ({
    title: item.title ?? "",
    link: `${item.link}&tag=${env.AMAZON_ASSOCIATE_TAG}`, // Append affiliate tag
    description: item.contentSnippet ?? "",
  }));
}
```

### 6.3 LLM (Azure OpenAI / Claude)
- **Model:** GPT-4o (via `@langchain/openai`) or Claude Sonnet (via `@anthropic-ai/sdk`).
- **Usage:** Copy generation in `copyWriter` node, product curation logic in `productMatcher` node.
- **Prompt structure:** System prompt defines the persona (Pinterest content strategist), user prompt injects product data + trend context.
- **Temperature:** 0.7 for copy generation (creative but controlled), 0.2 for curation/filtering (deterministic).
- **Token budget:** Keep pin descriptions under 200 tokens. Pinterest truncates long descriptions.

---

## 7. Compliance — NON-NEGOTIABLE Rules

These rules are absolute. No AI assistant should EVER generate code that violates them.

### 7.1 FTC / Amazon Affiliate Disclosure
- **EVERY** Pin description MUST include `#ad` or `#commissionsearned`.
- The `lib/disclosure.ts` module auto-appends disclosure hashtags. It must be called before ANY pin is published.
- NEVER remove or skip disclosure injection, even in test/dev mode.

```typescript
// lib/disclosure.ts
const DISCLOSURE_TAGS = "#ad #commissionsearned #affiliate";

export function injectDisclosure(description: string): string {
  const lower = description.toLowerCase();
  if (!lower.includes("#ad") && !lower.includes("#commissionsearned")) {
    return `${description.trimEnd()} ${DISCLOSURE_TAGS}`;
  }
  return description;
}
```

### 7.2 Amazon Image Integrity
- Amazon product images must NEVER be modified, cropped, filtered, or background-removed.
- The Playwright templates frame the image inside a designed container — the `<img>` element loads the raw Amazon URL.
- Any code that passes an Amazon image through Sharp, Jimp, Canvas, or any image manipulation library is a TOS violation.

### 7.3 Amazon Site List Declaration
- The Pinterest profile URL MUST be registered in the Amazon Associates dashboard under "Websites and Mobile App List" BEFORE any pins with affiliate links are published.
- Add a startup check or config validation that warns if this hasn't been confirmed.

### 7.4 Pinterest Anti-Spam
- **Max pins per day:** 5 (hard limit in `config/constants.ts`). Do NOT increase without manual review.
- **Jitter between posts:** Random delay of 15–45 minutes between each pin. NEVER post at fixed intervals.
- **Board distribution:** Rotate across at least 3 different boards. Never dump all pins on one board.
- **Visual uniqueness:** Each pin must use a different template variant. Never post the same template layout consecutively.

```typescript
// config/constants.ts
export const MAX_PINS_PER_DAY = 5;
export const MIN_POST_DELAY_MINUTES = 15;
export const MAX_POST_DELAY_MINUTES = 45;
export const MIN_BOARDS_ROTATION = 3;
export const MAX_AGENT_RETRIES = 3;
export const PRODUCT_MIN_RATING = 4.5;
```

```typescript
// lib/jitter.ts
import { MIN_POST_DELAY_MINUTES, MAX_POST_DELAY_MINUTES } from "@/config/constants";

export function jitterDelay(): Promise<void> {
  const delayMs =
    (Math.random() * (MAX_POST_DELAY_MINUTES - MIN_POST_DELAY_MINUTES) +
      MIN_POST_DELAY_MINUTES) *
    60 *
    1000;

  return new Promise((resolve) => setTimeout(resolve, delayMs));
}
```

### 7.5 Amazon Generative AI Clause — ⚠️ GRAY AREA

> **WARNING:** Amazon's Operating Agreement includes a March 2024 clause that prohibits using Amazon Special Links "in connection with generative AI." As of April 2026, Amazon has not clarified what this covers in practice and has not publicly enforced it against API-based integrations. **Developers building AI-powered affiliate tools are operating in a gray area.**

**Our mitigation strategy:**
- The **human-in-the-loop approval dashboard** is critical — it means a human reviews and approves every pin before publication. The AI assists with curation and copy, but a human makes the final publish decision.
- Keep audit logs of every approval action (who approved, when, what was modified).
- Monitor Amazon Associates TOS updates. If enforcement begins, the approval dashboard allows instant pivot to fully manual curation.
- NEVER remove the human-in-the-loop step. It's both a spam prevention measure and a defense against Amazon's generative AI TOS clause.

---

## 8. Agent State Schema

```typescript
// agents/state.ts

export interface SelectedProduct {
  asin: string;
  title: string;
  price: string;
  rating: number;
  imageUrl: string;           // Raw Amazon image — DO NOT MODIFY
  affiliateLink: string;      // Must include ?tag=yourtrackingid-21
  category: string;
}

export interface PinCopy {
  title: string;
  description: string;        // Must include disclosure tags
  altText: string;
}

export interface AgentState {
  // --- Trend Spotter outputs ---
  targetTrend: string;                     // e.g., "Ergonomic Wood Desk Setup"
  trendSource: "pinterest_trends" | "amazon_rss" | "google_trends";
  trendsTried: string[];                   // Previously attempted trends (for retry loop)

  // --- Product Matcher outputs ---
  productOptions: SelectedProduct[];       // Raw search results from Amazon
  selectedProduct: SelectedProduct | null; // Best match (or null if quality gate fails)

  // --- Copy Writer outputs ---
  pinCopy: PinCopy | null;

  // --- Image Designer outputs ---
  templateName: string;                    // Which HTML template to use
  imagePath: string | null;                // Local path to rendered PNG

  // --- Orchestration ---
  targetBoardId: string;                   // Pinterest board to post to
  retryCount: number;                      // Current retry iteration (max 3)
  status:
    | "trend_found"
    | "product_matched"
    | "copy_ready"
    | "image_ready"
    | "awaiting_approval"
    | "approved"
    | "published"
    | "rejected"
    | "failed";
  error: string | null;                    // Error message if status === "failed"
}
```

---

## 9. Environment Variables

```bash
# .env.example

# --- Pinterest ---
PINTEREST_APP_ID=
PINTEREST_APP_SECRET=
PINTEREST_ACCESS_TOKEN=
PINTEREST_BOARD_IDS=board_id_1,board_id_2,board_id_3

# --- Amazon Associates (Creators API — PA-API is deprecated) ---
AMAZON_ASSOCIATE_TAG=yourtrackingid-21           # ← -21 suffix for India
AMAZON_MARKETPLACE=www.amazon.in
AMAZON_CREATORS_API_KEY=                         # From Associates Central → Tools → Creators API
AMAZON_CREATORS_API_SECRET=                      # Shown only once — save securely

# --- LLM ---
LLM_PROVIDER=azure                               # "azure" | "anthropic"
AZURE_OPENAI_API_KEY=
AZURE_OPENAI_ENDPOINT=
AZURE_OPENAI_DEPLOYMENT=gpt-4o
ANTHROPIC_API_KEY=                               # Alternative to Azure

# --- Auth ---
NEXTAUTH_SECRET=                                 # Random secret for NextAuth.js
NEXTAUTH_URL=http://localhost:3000               # Your app URL

# --- Database ---
DATABASE_URL=file:./dev.db                       # SQLite for dev, PostgreSQL URL for prod

# --- App ---
APP_ENV=development                              # "development" | "production"
MAX_PINS_PER_DAY=5
LOG_LEVEL=info
```

### ⚠️ Credential Notes
- **Amazon Creators API keys** are NOT the same as old PA-API keys. You must generate new credentials from Associates Central → Tools → Creators API → Create Application → Add New Credential.
- **Creators API credentials are shown only once.** Download as CSV immediately.
- **Credentials are region-based** — same credentials work across all India marketplace locales.
- **Leave Creators API keys empty** if you haven't met the 10-sale threshold yet. The app falls back to RSS feeds automatically.

---

## 10. Build Phases & Priority

### Phase 1 — Walking Skeleton (Week 1)
> **Goal:** A hardcoded test pin appears on your Pinterest board.
- [ ] Next.js project scaffold with `config/env.ts` (Zod-validated settings)
- [ ] `lib/pinterest-client.ts` — Pinterest API wrapper with `createPin()`
- [ ] `app/api/pins/test/route.ts` — POST endpoint with hardcoded pin data
- [ ] Verify pin appears on board with correct title, description, link
- [ ] `lib/disclosure.ts` — Affiliate disclosure auto-injection

### Phase 2 — Real Data (Week 2)
> **Goal:** Amazon RSS products flow into the pipeline.
- [ ] `lib/amazon-rss.ts` — Parse Bestsellers/Movers RSS feeds with `rss-parser`
- [ ] Prisma schema for `Product`, `Pin`, `PostHistory` models
- [ ] `app/api/products/route.ts` — `GET /api/products?category=electronics`
- [ ] Filter logic: min rating, valid image URL, Prime eligible

### Phase 3 — Pin Image Generator (Week 2–3)
> **Goal:** Beautiful 1000×1500 pin images generated programmatically.
- [ ] Playwright setup + screenshot utility in `lib/designer.ts`
- [ ] 3–5 HTML/Tailwind pin templates in `templates/`
- [ ] Template rotation logic (never repeat same layout consecutively)
- [ ] Amazon image framed, NOT modified (TOS compliance)

### Phase 4 — Agentic Brain (Week 3–4)
> **Goal:** LangGraph JS orchestrates the full pipeline with quality gates.
- [ ] `agents/state.ts` — Full state TypeScript interface
- [ ] Agent nodes: `trendSpotter`, `productMatcher`, `copyWriter`, `imageDesigner`
- [ ] Conditional edges: quality gate retry loop (max 3)
- [ ] `interrupt()` before publish step (human-in-the-loop)
- [ ] `app/api/pins/generate/route.ts` — Triggers the full agent graph

### Phase 5 — Approval Dashboard (Week 4–5)
> **Goal:** Next.js UI for human review. Also serves as Pinterest API video demo.
- [ ] `components/ApprovalQueue.tsx` — Pending pins with Approve/Reject/Edit actions
- [ ] `components/PinPreview.tsx` — Visual preview matching actual Pinterest rendering
- [ ] `components/TrendFeed.tsx` — Current trends being monitored
- [ ] NextAuth.js Pinterest OAuth setup
- [ ] Record video demo → Submit to Pinterest for Standard Access

### Phase 6 — Creators API Integration (When Qualified)
> **Goal:** Replace RSS with rich product data from Creators API.
- [ ] `lib/amazon-creators.ts` — Creators API wrapper using Node.js SDK
- [ ] OAuth 2.0 / LwA authentication flow
- [ ] `SearchItems` for trend-based queries, `GetItems` for ASIN lookups
- [ ] OffersV2 integration for real-time pricing
- [ ] Feature flag to toggle between RSS and Creators API

### Phase 7 — Production Hardening (Week 5–6)
> **Goal:** Reliable, scheduled, compliant automation.
- [ ] Vercel Cron job configuration (`vercel.json`)
- [ ] Board rotation logic
- [ ] Rate limit tracking and daily cap enforcement
- [ ] PostgreSQL migration via Prisma
- [ ] Error alerting (Slack webhook or email on failures)
- [ ] Audit logging for all approval actions (generative AI TOS defense)
- [ ] Logging and observability

---

## 11. Testing Strategy

- **Unit tests (Vitest):** Every lib function, every agent node, every utility.
- **Integration tests:** Full pipeline run with mock Amazon data → mock Pinterest API.
- **Compliance tests:** Dedicated test suite that asserts:
  - Every generated description contains disclosure hashtags.
  - No image manipulation functions are called on Amazon URLs.
  - Daily pin count never exceeds `MAX_PINS_PER_DAY`.
  - Jitter delay is within configured bounds.
  - Affiliate tag always ends with `-21` for India marketplace.
  - Human approval step is never bypassed in the pipeline.
- **Agent tests:** Run the LangGraph with mock nodes to verify conditional edge routing (retry on no match, exit after max retries, proceed on quality match).

---

## 12. Common Pitfalls — AI Assistants READ THIS

1. **Pinterest `link` field:** The correct field name is `link`, NOT `dom_link`. Using `dom_link` silently fails — the pin posts without a click-through URL, meaning zero affiliate revenue.
2. **Amazon PA-API is DEAD:** Do NOT write any code referencing PA-API 5.0, `paapi5-nodejs-sdk`, AWS signature auth, or `webservices.amazon.com/paapi5/`. Use the **Creators API** with OAuth 2.0 / LwA auth instead. If Creators API keys aren't available, use RSS feeds.
3. **Amazon affiliate tag suffix:** For `amazon.in`, tags end with **`-21`**, NOT `-20`. Using `-20` means zero commission for India traffic.
4. **Amazon image modification:** NEVER pass Amazon product image URLs through Sharp, Jimp, Canvas, Pillow, or any processing library. Load them raw in HTML `<img>` tags inside Playwright templates.
5. **Disclosure injection:** ALWAYS call `injectDisclosure()` before publishing. No exceptions, no "I'll add it later."
6. **Hardcoded secrets:** NEVER put API keys, tokens, or secrets in source code. Always use `.env.local` + Zod validation.
7. **Pinterest rate limits:** The 5-pin daily cap is a business rule, not a technical limit. Do not override it.
8. **Human-in-the-loop is mandatory:** NEVER create a code path that bypasses human approval and posts directly to Pinterest. This is both a spam prevention measure and a defense against Amazon's generative AI TOS clause.
9. **Blocking operations in API routes:** NEVER use synchronous `fs.readFileSync()` or blocking loops in Next.js route handlers. Use `fs.promises` and async patterns.
10. **Creators API credentials ≠ PA-API keys:** They are completely different credential pairs with different auth mechanisms. Do not try to reuse old PA-API credentials.

---

## 13. Key Dependencies

```json
{
  "dependencies": {
    "next": "^14.0.0",
    "react": "^18.0.0",
    "react-dom": "^18.0.0",
    "typescript": "^5.0.0",
    "@langchain/langgraph": "latest",
    "@langchain/core": "latest",
    "@langchain/openai": "latest",
    "@anthropic-ai/sdk": "latest",
    "next-auth": "^4.0.0",
    "@prisma/client": "latest",
    "prisma": "latest",
    "zod": "^3.0.0",
    "rss-parser": "^3.0.0",
    "playwright": "latest",
    "@tanstack/react-query": "^5.0.0",
    "tailwindcss": "^3.0.0"
  },
  "devDependencies": {
    "vitest": "latest",
    "@types/node": "latest",
    "@types/react": "latest"
  }
}
```

---

*Last updated: April 17, 2026*
*Maintainer: Bhaskar (Nitin Bhaskar)*

# pin-affiliate-agent

Pinterest affiliate auto-poster scaffold built with Next.js, TypeScript, Pinterest API wiring, RSS-backed product ingestion, and Playwright image rendering.

## Getting Started

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Add your Pinterest credentials and board IDs.
4. Start the app with `npm run dev`.
5. Trigger the Phase 1 test endpoint with `POST /api/pins/test`.
6. Fetch RSS products with `GET /api/products?category=electronics`.
7. Generate a draft pin with `POST /api/pins/generate`.
8. Review pending pins with `GET /api/approval?status=pending`.
9. Approve or reject with `POST /api/approval`.
10. Publish an approved pin with `POST /api/pins/publish`.
11. Monitor trend/queue telemetry with `GET /api/trends`.
12. Trigger scheduled automation logic with `GET /api/cron` (set `CRON_SECRET` for protection).
13. Check current publish/write envelope with `GET /api/rate-limit`.
14. Sign in reviewer session with `GET /api/auth/signin` (Pinterest OAuth).

## Current Scope

- Next.js App Router scaffold
- Strict TypeScript configuration
- Zod-based environment validation
- Pinterest API client with hardcoded test pin route
- Disclosure utility for FTC / Amazon compliance
- Amazon RSS parser and quality gate filtering
- Prisma schema (`Product`, `Pin`, `PostHistory`) and client setup
- `/api/products` endpoint with optional persistence (`persist=true`)
- Playwright renderer (`lib/designer.ts`) and three pin templates
- `/api/pins/generate` endpoint for human-review drafts (`PENDING_APPROVAL`)
- `/api/approval` endpoint for approve/reject actions and review queue reads
- `/api/pins/publish` endpoint with disclosure guard, daily cap, and post history logging
- Board rotation and template non-repetition helpers for anti-spam hygiene
- LangGraph orchestrator (`agents/graph.ts`) with retry loop and approval interrupt stage
- Pin-level graph thread continuity (`graphThreadId`) so approval decisions can resume interrupted graph runs
- SQLite-backed graph checkpoint persistence via `GRAPH_CHECKPOINT_DB_PATH` (with automatic memory fallback warning)
- `targetTrend` persistence on pin drafts to improve trend telemetry and retry visibility
- `/api/pins/[pinId]/image` route for safe preview delivery of generated local pin images
- `/api/trends` API + dashboard feed for trend signals, status distribution, and board/template usage
- `/api/cron` orchestration endpoint with guarded publish-vs-generate decisions, jitter-aware pacing, and queue backpressure
- `lib/rate-limiter.ts` + `/api/rate-limit` for Pinterest daily write tracking and visibility
- Publish-time compliance hard guard against consecutive template reuse
- NextAuth Pinterest OAuth route (`/api/auth/[...nextauth]`) with custom provider wiring
- Optional approval-action auth enforcement via `AUTH_REQUIRED=true`

## Helpful Commands

- `npm run db:generate` generates Prisma client from `prisma/schema.prisma`
- `npm run db:migrate -- --name init` creates and applies your first local migration
- `npm run designer:install-browser` installs Chromium for Playwright rendering

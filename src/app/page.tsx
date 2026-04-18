const phases = [
  {
    label: "Phase 1",
    title: "Walking Skeleton",
    copy:
      "A hardcoded Pinterest pin route, validated env access, and compliance-safe disclosure injection.",
  },
  {
    label: "Phase 2",
    title: "Real Product Data",
    copy:
      "RSS-backed product ingestion, quality gates, and Prisma persistence are now in place.",
  },
  {
    label: "Phase 3+",
    title: "Image + Agent Pipeline",
    copy:
      "LangGraph-driven draft generation, approval interrupts, and guarded publishing are now wired end to end.",
  },
];

const links = [
  {
    href: "/api/pins/test",
    title: "Test Route",
    copy: "POST here to send the hardcoded validation pin to Pinterest.",
  },
  {
    href: "/api/pins/generate",
    title: "Generate Draft Pin",
    copy: "POST to create a pending-approval draft pin with rendered template image.",
  },
  {
    href: "/api/approval?status=pending",
    title: "Approval API",
    copy: "GET pending items or POST approve/reject actions with optional copy edits.",
  },
  {
    href: "/api/pins/publish",
    title: "Publish API",
    copy: "POST an approved pin for Pinterest publish with cap enforcement and audit logging.",
  },
  {
    href: "/api/products?category=electronics",
    title: "Products API",
    copy: "GET RSS-backed products with quality gating and optional persistence.",
  },
  {
    href: "/api/trends",
    title: "Trends API",
    copy: "GET live trend signals, queue status distribution, and board/template telemetry.",
  },
  {
    href: "/api/auth/signin",
    title: "Auth Sign-In",
    copy: "Start Pinterest OAuth sign-in flow for reviewer sessions (when configured).",
  },
  {
    href: "/api/cron",
    title: "Cron API",
    copy: "GET scheduler action routing for publish/generate with jitter-aware safeguards.",
  },
  {
    href: "/api/rate-limit",
    title: "Rate Limit API",
    copy: "GET current app publish cap and Pinterest write-usage envelope for today.",
  },
  {
    href: "/approval",
    title: "Approval Queue",
    copy: "Review queue with live pin previews, approve/reject actions, and publish controls.",
  },
  {
    href: "/trends",
    title: "Trend Monitor",
    copy: "Live trend signals, board/template usage, and pipeline status snapshots.",
  },
];

export default function HomePage() {
  return (
    <main className="grain min-h-screen px-6 py-10 md:px-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-10">
        <section className="rounded-[32px] border border-black/10 bg-white/80 p-8 shadow-card backdrop-blur md:p-12">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="font-display text-sm uppercase tracking-[0.3em] text-moss">
                pin-affiliate-agent
              </p>
              <h1 className="mt-4 max-w-2xl font-display text-4xl leading-tight md:text-6xl">
                Build the demand-driven Pinterest autoposter one reliable layer
                at a time.
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-8 text-black/75">
                This scaffold covers the first delivery slice: a clean Next.js
                base, runtime-safe configuration, and a Pinterest test path that
                respects disclosure rules from day one.
              </p>
            </div>

            <div className="rounded-[28px] bg-ink px-6 py-5 text-canvas">
              <p className="text-sm uppercase tracking-[0.2em] text-sand">
                Current focus
              </p>
              <p className="mt-2 font-display text-2xl">Draft to publish loop</p>
              <p className="mt-3 max-w-xs text-sm leading-6 text-canvas/75">
                Human-reviewed draft creation and guarded publish endpoints with
                compliance checks and history logging.
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {phases.map((phase) => (
            <article
              key={phase.title}
              className="rounded-[28px] border border-black/10 bg-white/75 p-6 shadow-card"
            >
              <p className="text-sm uppercase tracking-[0.24em] text-ember">
                {phase.label}
              </p>
              <h2 className="mt-3 font-display text-2xl">{phase.title}</h2>
              <p className="mt-4 leading-7 text-black/70">{phase.copy}</p>
            </article>
          ))}
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {links.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-[28px] border border-black/10 bg-[#fdf9f3] p-6 transition hover:-translate-y-1 hover:border-moss hover:shadow-card"
            >
              <p className="font-display text-2xl">{item.title}</p>
              <p className="mt-4 leading-7 text-black/70">{item.copy}</p>
            </a>
          ))}
        </section>
      </div>
    </main>
  );
}

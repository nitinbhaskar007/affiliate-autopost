import { TrendFeed } from "@/components/TrendFeed";

export default function TrendsPage() {
  return (
    <main className="min-h-screen px-6 py-10 md:px-10">
      <div className="mx-auto max-w-6xl">
        <section className="rounded-[32px] border border-black/10 bg-white/80 p-8 shadow-card">
          <p className="text-sm uppercase tracking-[0.28em] text-ember">
            Demand discovery
          </p>
          <h1 className="mt-4 font-display text-4xl">Trend monitor</h1>
          <p className="mt-6 max-w-3xl leading-8 text-black/70">
            Track recent trend signals, board distribution, template usage, and
            queue status from live pipeline activity. This makes retry behavior
            and demand alignment visible before publish.
          </p>
        </section>
        <TrendFeed />
      </div>
    </main>
  );
}

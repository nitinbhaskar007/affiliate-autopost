"use client";

import type { TrendRecentPin, TrendStatusItem } from "@/hooks/useTrends";
import { useTrends } from "@/hooks/useTrends";

function toFriendlyStatus(
  status: TrendStatusItem["status"] | TrendRecentPin["status"],
): string {
  return status.toLowerCase().replaceAll("_", " ");
}

export function TrendFeed() {
  const { data, error, isLoading } = useTrends();

  if (isLoading) {
    return (
      <section className="mt-8 rounded-[32px] border border-black/10 bg-white/80 p-6 shadow-card md:p-8">
        <p className="text-sm text-black/60">Loading trend feed...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="mt-8 rounded-[32px] border border-black/10 bg-white/80 p-6 shadow-card md:p-8">
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="mt-8 rounded-[32px] border border-black/10 bg-white/80 p-6 shadow-card md:p-8">
        <p className="text-sm text-black/60">No trend data available yet.</p>
      </section>
    );
  }

  return (
    <section className="mt-8 rounded-[32px] border border-black/10 bg-white/80 p-6 shadow-card md:p-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.22em] text-ember">
            Live from pipeline
          </p>
          <h2 className="mt-2 font-display text-3xl">Trend feed</h2>
        </div>
        <p className="text-sm text-black/65">
          {data.totals.pinsScanned} pins scanned in the last {data.window.days} days
        </p>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-5">
        {data.status.map((item) => (
          <article
            key={item.status}
            className="rounded-xl border border-black/10 bg-[#fdf9f3] px-4 py-3"
          >
            <p className="text-[11px] uppercase tracking-[0.14em] text-black/55">
              {toFriendlyStatus(item.status)}
            </p>
            <p className="mt-1 font-display text-2xl">{item.count}</p>
          </article>
        ))}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-black/10 bg-[#fdf9f3] p-4">
          <h3 className="font-display text-xl">Top trend signals</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.trendSignals.length === 0 ? (
              <p className="text-sm text-black/60">No trend signals yet.</p>
            ) : (
              data.trendSignals.slice(0, 8).map((signal) => (
                <span
                  key={signal.trend}
                  className="rounded-full border border-black/10 bg-white px-3 py-1 text-xs"
                >
                  {signal.trend} ({signal.count})
                </span>
              ))
            )}
          </div>
        </article>

        <article className="rounded-2xl border border-black/10 bg-[#fdf9f3] p-4">
          <h3 className="font-display text-xl">Board usage</h3>
          <div className="mt-3 space-y-2 text-sm">
            {data.boardUsage.slice(0, 6).map((board) => (
              <p key={board.boardId} className="flex items-center justify-between">
                <span className="truncate pr-3">{board.boardId}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs">
                  {board.count}
                </span>
              </p>
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-black/10 bg-[#fdf9f3] p-4">
          <h3 className="font-display text-xl">Template usage</h3>
          <div className="mt-3 space-y-2 text-sm">
            {data.templateUsage.slice(0, 6).map((template) => (
              <p
                key={template.templateName}
                className="flex items-center justify-between"
              >
                <span className="truncate pr-3">{template.templateName}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs">
                  {template.count}
                </span>
              </p>
            ))}
          </div>
        </article>
      </div>

      <div className="mt-6 rounded-2xl border border-black/10 bg-[#fdf9f3] p-4">
        <h3 className="font-display text-xl">Recent drafts</h3>
        <div className="mt-3 grid gap-3">
          {data.recentPins.slice(0, 10).map((pin) => (
            <article
              key={pin.id}
              className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm"
            >
              <p className="font-medium text-black/85">{pin.title}</p>
              <p className="mt-1 text-xs text-black/60">
                Trend: {pin.targetTrend ?? "n/a"} • Board: {pin.boardId}
              </p>
              <p className="mt-1 text-xs text-black/60">
                Template: {pin.templateName ?? "n/a"} • Status:{" "}
                {toFriendlyStatus(pin.status)}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

import type { AgentState } from "@/agents/state";

function toTitleCase(value: string): string {
  return value
    .replaceAll("_", " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function uniqueValues(values: string[]): string[] {
  return Array.from(
    new Set(
      values
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  );
}

export async function trendSpotter(
  state: AgentState,
): Promise<Partial<AgentState>> {
  const categoryLabel = toTitleCase(state.category);
  const fallbackTrend = `${categoryLabel} Ideas`;
  const desiredTrend = state.targetTrend.trim() || fallbackTrend;

  const trendCandidates = uniqueValues([
    desiredTrend,
    `${categoryLabel} Must Haves`,
    `${categoryLabel} Essentials`,
    `${categoryLabel} Bestsellers`,
  ]);

  const unseenTrend = trendCandidates.find(
    (candidate) => !state.trendsTried.includes(candidate),
  );
  const nextTrend =
    unseenTrend ??
    trendCandidates[state.retryCount % trendCandidates.length] ??
    fallbackTrend;

  const trendsTried = state.trendsTried.includes(nextTrend)
    ? state.trendsTried
    : [...state.trendsTried, nextTrend];

  return {
    targetTrend: nextTrend,
    trendsTried,
    status: "trend_found",
    error: null,
  };
}

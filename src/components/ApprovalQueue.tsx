"use client";

import { PinPreview } from "@/components/PinPreview";
import {
  APPROVAL_FILTERS,
  type StatusFilter,
  useApprovalQueue,
} from "@/hooks/useApprovalQueue";

function toFriendlyStatus(
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "PUBLISHED" | "FAILED",
): string {
  return status.toLowerCase().replaceAll("_", " ");
}

export function ApprovalQueue() {
  const {
    filter,
    setFilter,
    items,
    error,
    isLoading,
    isPending,
    approvePin,
    rejectPin,
    publishPin,
  } = useApprovalQueue("pending");

  return (
    <section className="mt-8 rounded-[32px] border border-black/10 bg-white/80 p-6 shadow-card md:p-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.22em] text-moss">Queue</p>
          <h2 className="mt-2 font-display text-3xl">Review and publish</h2>
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="approval-filter" className="text-sm text-black/70">
            Status
          </label>
          <select
            id="approval-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value as StatusFilter)}
            className="rounded-xl border border-black/20 bg-white px-3 py-2 text-sm"
          >
            {APPROVAL_FILTERS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {isLoading ? (
        <p className="mt-6 text-sm text-black/60">Loading queue...</p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-sm text-black/60">No pins found for this filter.</p>
      ) : (
        <div className="mt-6 grid gap-4">
          {items.map((pin) => (
            <article
              key={pin.id}
              className="rounded-2xl border border-black/10 bg-[#fdf9f3] p-4 md:p-5"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs uppercase tracking-[0.2em] text-ember">
                    {toFriendlyStatus(pin.status)}
                  </p>
                  <h3 className="mt-2 font-display text-2xl">{pin.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-black/75">
                    {pin.description}
                  </p>
                  <p className="mt-3 text-xs text-black/55">
                    Trend: {pin.targetTrend ?? "n/a"}
                  </p>
                  <p className="mt-3 text-xs text-black/55">Board: {pin.boardId}</p>
                  <p className="mt-1 text-xs text-black/55">
                    Template: {pin.templateName ?? "n/a"}
                  </p>
                  <p className="mt-1 text-xs text-black/55">Link: {pin.link}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {pin.status === "PENDING_APPROVAL" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => approvePin(pin.id)}
                          disabled={isPending}
                          className="rounded-xl bg-moss px-4 py-2 text-sm text-white disabled:opacity-60"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectPin(pin.id)}
                          disabled={isPending}
                          className="rounded-xl border border-black/20 bg-white px-4 py-2 text-sm disabled:opacity-60"
                        >
                          Reject
                        </button>
                      </>
                    ) : null}
                    {pin.status === "APPROVED" ? (
                      <button
                        type="button"
                        onClick={() => publishPin(pin.id)}
                        disabled={isPending}
                        className="rounded-xl bg-ember px-4 py-2 text-sm text-white disabled:opacity-60"
                      >
                        Publish
                      </button>
                    ) : null}
                  </div>
                </div>

                <PinPreview
                  pinId={pin.id}
                  title={pin.title}
                  description={pin.description}
                  boardId={pin.boardId}
                  status={pin.status}
                  targetTrend={pin.targetTrend}
                  templateName={pin.templateName}
                  product={pin.product}
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

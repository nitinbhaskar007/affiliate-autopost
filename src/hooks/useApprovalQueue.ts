"use client";

import { useCallback, useEffect, useState, useTransition } from "react";

export type StatusFilter =
  | "pending"
  | "approved"
  | "rejected"
  | "published"
  | "failed"
  | "all";

export interface ApprovalProduct {
  asin: string;
  title: string;
  imageUrl: string;
  rating: number | null;
  priceText: string | null;
  category: string;
}

export interface ApprovalPin {
  id: string;
  boardId: string;
  targetTrend: string | null;
  templateName: string | null;
  title: string;
  description: string;
  link: string;
  imagePath: string | null;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "PUBLISHED" | "FAILED";
  approvedBy: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  product: ApprovalProduct | null;
}

export const APPROVAL_FILTERS: StatusFilter[] = [
  "pending",
  "approved",
  "rejected",
  "failed",
  "published",
  "all",
];

async function parseJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export function useApprovalQueue(defaultFilter: StatusFilter = "pending") {
  const [filter, setFilter] = useState<StatusFilter>(defaultFilter);
  const [items, setItems] = useState<ApprovalPin[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const loadQueue = useCallback(async (status: StatusFilter) => {
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch(`/api/approval?status=${status}&limit=30`, {
        cache: "no-store",
      });
      const data = await parseJson<{
        ok: boolean;
        items?: ApprovalPin[];
        error?: string;
      }>(response);

      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? "Unable to load approval queue.");
      }

      setItems(data.items ?? []);
    } catch (fetchError) {
      const message =
        fetchError instanceof Error
          ? fetchError.message
          : "Unable to load approval queue.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue(filter);
  }, [filter, loadQueue]);

  const runAction = useCallback(
    (pinId: string, action: "approve" | "reject") => {
      startTransition(async () => {
        try {
          const response = await fetch("/api/approval", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              pinId,
              action,
            }),
          });

          const data = await parseJson<{ ok: boolean; error?: string }>(response);
          if (!response.ok || !data.ok) {
            throw new Error(data.error ?? "Action failed.");
          }

          await loadQueue(filter);
        } catch (actionError) {
          const message =
            actionError instanceof Error ? actionError.message : "Action failed.";
          setError(message);
        }
      });
    },
    [filter, loadQueue],
  );

  const publishPin = useCallback(
    (pinId: string) => {
      startTransition(async () => {
        try {
          const response = await fetch("/api/pins/publish", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              pinId,
            }),
          });

          const data = await parseJson<{ ok: boolean; error?: string }>(response);
          if (!response.ok || !data.ok) {
            throw new Error(data.error ?? "Publish failed.");
          }

          await loadQueue(filter);
        } catch (publishError) {
          const message =
            publishError instanceof Error ? publishError.message : "Publish failed.";
          setError(message);
        }
      });
    },
    [filter, loadQueue],
  );

  return {
    filter,
    setFilter,
    items,
    error,
    isLoading,
    isPending,
    refresh: () => loadQueue(filter),
    approvePin: (pinId: string) => runAction(pinId, "approve"),
    rejectPin: (pinId: string) => runAction(pinId, "reject"),
    publishPin,
  };
}

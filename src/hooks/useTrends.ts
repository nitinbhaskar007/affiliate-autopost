"use client";

import { useCallback, useEffect, useState } from "react";

export interface TrendStatusItem {
  status: "PENDING_APPROVAL" | "APPROVED" | "PUBLISHED" | "REJECTED" | "FAILED";
  count: number;
}

export interface TrendBoardUsage {
  boardId: string;
  count: number;
}

export interface TemplateUsage {
  templateName: string;
  count: number;
}

export interface TrendSignal {
  trend: string;
  count: number;
}

export interface TrendRecentPin {
  id: string;
  title: string;
  targetTrend: string | null;
  boardId: string;
  templateName: string | null;
  status: "PENDING_APPROVAL" | "APPROVED" | "PUBLISHED" | "REJECTED" | "FAILED";
  createdAt: string;
}

export interface TrendResponse {
  ok: boolean;
  window: {
    days: number;
  };
  totals: {
    pinsScanned: number;
    queueSize: number;
  };
  status: TrendStatusItem[];
  boardUsage: TrendBoardUsage[];
  templateUsage: TemplateUsage[];
  trendSignals: TrendSignal[];
  recentPins: TrendRecentPin[];
  error?: string;
}

export function useTrends() {
  const [data, setData] = useState<TrendResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadTrends = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/trends?windowDays=14&limit=16", {
        cache: "no-store",
      });
      const json = (await response.json()) as TrendResponse;

      if (!response.ok || !json.ok) {
        throw new Error(json.error ?? "Unable to load trend feed.");
      }

      setData(json);
    } catch (fetchError) {
      const message =
        fetchError instanceof Error
          ? fetchError.message
          : "Unable to load trend feed.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrends();
  }, [loadTrends]);

  return {
    data,
    error,
    isLoading,
    refresh: loadTrends,
  };
}

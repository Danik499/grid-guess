import { useEffect, useState } from "react";
import type { RoundProgress } from "../lib/daily";
import type { DayStats } from "../lib/dailyStats";
import { fetchStats, submitResult, wasSubmitted } from "../lib/statsApi";

export type DailyStatsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; stats: DayStats };

/** Submits the finished day once, then loads how everyone else did. */
export function useDailyStats(
  day: string,
  rounds: RoundProgress[],
): DailyStatsState {
  const [state, setState] = useState<DailyStatsState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load(): Promise<DayStats> {
      if (!wasSubmitted(day)) {
        try {
          const fresh = await submitResult(day, rounds, signal);
          if (fresh) return fresh;
        } catch (error) {
          if (signal.aborted) throw error;
          // Offline or server error: still show stats; retry the submit next visit
        }
      }
      return fetchStats(day, signal);
    }

    load().then(
      (stats) => setState({ status: "ready", stats }),
      () => {
        if (!signal.aborted) setState({ status: "error" });
      },
    );
    return () => controller.abort();
    // The rounds are final by the time the summary shows, so `day` is enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  return state;
}

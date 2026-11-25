import { outcomeOf, type DayStats, type ResultBody } from "./dailyStats";
import type { RoundProgress } from "./daily";

const PLAYER_KEY = "gridguess-player";
const submittedKey = (day: string) => `gridguess-submitted-${day}`;

// Used when storage is blocked: stats still work, but only for this page load
let memoryPlayerId: string | null = null;

/** Anonymous id for this browser, made on first use. */
export function playerId() {
  try {
    let id = localStorage.getItem(PLAYER_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(PLAYER_KEY, id);
    }
    return id;
  } catch {
    memoryPlayerId ??= crypto.randomUUID();
    return memoryPlayerId;
  }
}

export function wasSubmitted(day: string) {
  try {
    return localStorage.getItem(submittedKey(day)) !== null;
  } catch {
    return false;
  }
}

function markSubmitted(day: string) {
  try {
    localStorage.setItem(submittedKey(day), "1");
  } catch {
    // See playerId
  }
}

/**
 * Sends the day's result. Returns fresh stats that include it, or null when
 * the server already has a result for this player and day, or refuses it.
 * Throws on network or server errors, so the next visit tries again.
 */
export async function submitResult(
  day: string,
  rounds: RoundProgress[],
  signal?: AbortSignal,
): Promise<DayStats | null> {
  const body: ResultBody = {
    day,
    playerId: playerId(),
    rounds: rounds.map(outcomeOf),
  };
  const response = await fetch("/api/results", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  // 409: sent before; 400: e.g. a day the server no longer accepts;
  // 429: this network's cap for the day is used up. None will succeed on a retry.
  if ([400, 409, 429].includes(response.status)) {
    markSubmitted(day);
    return null;
  }
  if (!response.ok) throw new Error(`Submit failed: ${response.status}`);
  markSubmitted(day);
  return (await response.json()) as DayStats;
}

export async function fetchStats(
  day: string,
  signal?: AbortSignal,
): Promise<DayStats> {
  const response = await fetch(`/api/stats?day=${encodeURIComponent(day)}`, {
    signal,
  });
  if (!response.ok) throw new Error(`Stats failed: ${response.status}`);
  return (await response.json()) as DayStats;
}

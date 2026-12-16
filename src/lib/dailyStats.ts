// The stats API contract, shared by the app and worker/index.ts.
// Keep this file free of imports: the Worker compiles it too.

/** Body of `GET /api/stats`, and of a successful `POST /api/results`. */
export interface DayStats {
  day: string;
  players: number;
  /** `scores[n]` is how many players scored `n` points. */
  scores: number[];
  /** `rounds[r][t]`: players who found round `r` on try `t`; `t = 0` is missed. */
  rounds: number[][];
}

/** Body of `POST /api/results`. */
export interface ResultBody {
  day: string;
  playerId: string;
  /** Per round: the try the cell was found on (1-3), or 0 if not found. */
  rounds: number[];
}

/** A round in the API's format: the try it was found on, or 0 if missed. */
export const outcomeOf = (round: { tries: unknown[]; found: boolean }) =>
  round.found ? round.tries.length : 0;

/** Share of players who scored less than `score`, from 0 to 1. */
export function beatShare({ scores, players }: DayStats, score: number) {
  if (players === 0) return 0;
  const lower = scores.slice(0, score).reduce((a, b) => a + b, 0);
  return lower / players;
}

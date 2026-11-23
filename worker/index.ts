// Keep in step with `dailyRounds` and `TRIES_PER_ROUND` in src/lib/daily.ts
const ROUNDS = 5;
const TRIES_PER_ROUND = 3;
const MAX_POINTS = ROUNDS * TRIES_PER_ROUND;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Body of `POST /api/results`. */
interface ResultBody {
  day: string;
  playerId: string;
  /** Per round: the try the cell was found on (1-3), or 0 if not found. */
  rounds: number[];
}

/** Body of `GET /api/stats`. */
export interface DayStats {
  day: string;
  players: number;
  /** `scores[n]` is how many players scored `n` points. */
  scores: number[];
  /** `rounds[r][t]`: players who found round `r` on try `t`; `t = 0` is missed. */
  rounds: number[][];
}

const error = (status: number, message: string) =>
  Response.json({ error: message }, { status });

/**
 * A player's `dailyKey` is their local date, which is up to a day either
 * side of the UTC date. Allow that much and nothing further.
 */
function isCurrentDay(day: string) {
  if (!DAY.test(day)) return false;
  const time = Date.parse(`${day}T00:00:00Z`);
  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.abs(time - today) <= 86_400_000;
}

function parseResult(body: unknown): ResultBody | null {
  if (typeof body !== "object" || body === null) return null;
  const { day, playerId, rounds } = body as Record<string, unknown>;
  if (typeof day !== "string" || !isCurrentDay(day)) return null;
  if (typeof playerId !== "string" || !UUID.test(playerId)) return null;
  if (
    !Array.isArray(rounds) ||
    rounds.length !== ROUNDS ||
    !rounds.every((t) => Number.isInteger(t) && t >= 0 && t <= TRIES_PER_ROUND)
  ) {
    return null;
  }
  return { day, playerId: playerId.toLowerCase(), rounds };
}

/** 3, 2 or 1 points for finding the cell on the 1st, 2nd or 3rd try. */
const scoreOf = (rounds: number[]) =>
  rounds.reduce((sum, t) => sum + (t ? TRIES_PER_ROUND + 1 - t : 0), 0);

async function submitResult(request: Request, env: Env) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "Body must be JSON");
  }
  const result = parseResult(body);
  if (!result) return error(400, "Invalid result");

  // The trigger in migrations/0001_init.sql updates the running totals
  const { meta } = await env.DB.prepare(
    `INSERT INTO results (day, player_id, score, rounds) VALUES (?, ?, ?, ?)
     ON CONFLICT (day, player_id) DO NOTHING`,
  )
    .bind(result.day, result.playerId, scoreOf(result.rounds), JSON.stringify(result.rounds))
    .run();
  if (meta.changes === 0) return error(409, "Already submitted for this day");
  return new Response(null, { status: 201 });
}

async function getStats(day: string, env: Env): Promise<DayStats> {
  const [scoreRows, roundRows] = await env.DB.batch<Record<string, number>>([
    env.DB.prepare("SELECT score, count FROM score_counts WHERE day = ?").bind(day),
    env.DB.prepare("SELECT round, outcome, count FROM round_counts WHERE day = ?").bind(day),
  ]);
  const scores = Array<number>(MAX_POINTS + 1).fill(0);
  for (const { score, count } of scoreRows.results) scores[score] = count;
  const rounds = Array.from({ length: ROUNDS }, () =>
    Array<number>(TRIES_PER_ROUND + 1).fill(0),
  );
  for (const { round, outcome, count } of roundRows.results) {
    rounds[round][outcome] = count;
  }
  return { day, players: scores.reduce((a, b) => a + b, 0), scores, rounds };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/results") {
      if (request.method !== "POST") return error(405, "Use POST");
      return submitResult(request, env);
    }

    if (url.pathname === "/api/stats") {
      if (request.method !== "GET") return error(405, "Use GET");
      const day = url.searchParams.get("day") ?? "";
      if (!DAY.test(day)) return error(400, "Pass ?day=YYYY-MM-DD");

      // Everyone gets the same stats for a day, so cache them briefly.
      // The Cache API works on a custom domain, not on *.workers.dev.
      const cache = caches.default;
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = Response.json(await getStats(day, env), {
        headers: { "Cache-Control": "public, max-age=60" },
      });
      ctx.waitUntil(cache.put(request, response.clone()));
      return response;
    }

    return error(404, "Not found");
  },
} satisfies ExportedHandler<Env>;

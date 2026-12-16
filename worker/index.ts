import type { DayStats, ResultBody } from "../src/lib/dailyStats";

// Keep in step with `dailyRounds` and `TRIES_PER_ROUND` in src/lib/daily.ts
const ROUNDS = 5;
const TRIES_PER_ROUND = 3;
const MAX_POINTS = ROUNDS * TRIES_PER_ROUND;

/**
 * Results accepted per network per day. Not 1: households, schools and
 * mobile carriers put many players behind one IP. It bounds how many fake
 * results one machine can add, not who may play.
 */
const RESULTS_PER_IP_PER_DAY = 20;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/**
 * The client's network: the full address for IPv4, the /64 prefix for IPv6,
 * since one IPv6 user usually holds a whole /64.
 */
function networkOf(ip: string) {
  if (!ip.includes(":")) return ip;
  // Expand "::" so the first four groups are the real /64 prefix
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::")
    ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right]
    : left;
  return groups
    .slice(0, 4)
    .map((g) => g.toLowerCase().replace(/^0+(?=.)/, ""))
    .join(":") + "::/64";
}

/** Keyed hash of the day and network, so stored values change every day. */
async function ipHash(request: Request, day: string, env: Env) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.IP_HASH_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${day}|${networkOf(ip)}`),
  );
  return [...new Uint8Array(mac)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function submitResult(request: Request, env: Env) {
  if (!env.IP_HASH_KEY) {
    console.error("IP_HASH_KEY secret is not set");
    return error(500, "Server misconfigured");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "Body must be JSON");
  }
  const result = parseResult(body);
  if (!result) return error(400, "Invalid result");
  const hash = await ipHash(request, result.day, env);

  // One statement, so the cap check and the insert cannot race.
  // The trigger in migrations/0001_init.sql updates the running totals.
  const { meta } = await env.DB.prepare(
    `INSERT INTO results (day, player_id, score, rounds, ip_hash)
     SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (SELECT count(*) FROM results WHERE day = ?1 AND ip_hash = ?5) < ?6
     ON CONFLICT (day, player_id) DO NOTHING`,
  )
    .bind(
      result.day,
      result.playerId,
      scoreOf(result.rounds),
      JSON.stringify(result.rounds),
      hash,
      RESULTS_PER_IP_PER_DAY,
    )
    .run();
  if (meta.changes === 0) {
    const existing = await env.DB.prepare(
      "SELECT 1 FROM results WHERE day = ? AND player_id = ?",
    )
      .bind(result.day, result.playerId)
      .first();
    return existing
      ? error(409, "Already submitted for this day")
      : error(429, "Too many results from this network today");
  }
  // Fresh stats, so the player sees their own result without waiting for
  // the cached GET /api/stats to expire
  return Response.json(await getStats(result.day, env), { status: 201 });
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

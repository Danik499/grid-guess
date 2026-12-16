// Fills the LOCAL D1 database with made-up results, to see the stats charts
// with realistic numbers. Never touches the deployed database.
//
//   npm run db:seed:local            300 results for today
//   npm run db:seed:local -- 1000 2026-11-23

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
// Same format as dailyKey in src/lib/daily.ts: the local date
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const count = Number(process.argv[2] ?? 300);
const day = process.argv[3] ?? today;
if (!Number.isInteger(count) || count < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
  console.error("Usage: seed-local-stats.mjs [count] [YYYY-MM-DD]");
  process.exit(1);
}

// Chance of finding a round on try 1, 2, 3; the rest is a miss.
// Order matches dailyRounds: easy, easy, medium, medium, hard
const odds = [
  [0.55, 0.2, 0.1],
  [0.5, 0.2, 0.12],
  [0.35, 0.2, 0.15],
  [0.3, 0.2, 0.15],
  [0.15, 0.15, 0.15],
];

function outcome([p1, p2, p3], skill) {
  const r = Math.random() / skill;
  if (r < p1) return 1;
  if (r < p1 + p2) return 2;
  if (r < p1 + p2 + p3) return 3;
  return 0;
}

const rows = Array.from({ length: count }, () => {
  // Some players are better than others, so scores spread out
  const skill = 0.6 + Math.random() * 0.8;
  const rounds = odds.map((o) => outcome(o, skill));
  const score = rounds.reduce((s, t) => s + (t ? 4 - t : 0), 0);
  return `('${day}', '${crypto.randomUUID()}', ${score}, '${JSON.stringify(rounds)}')`;
});

const dir = mkdtempSync(join(tmpdir(), "graticule-seed-"));
const file = join(dir, "seed.sql");
writeFileSync(
  file,
  `INSERT INTO results (day, player_id, score, rounds) VALUES\n${rows.join(",\n")};\n`,
);
try {
  execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "grid-guess", "--local", `--file=${file}`],
    { stdio: "inherit" },
  );
  console.log(`Seeded ${count} results for ${day} into the local database.`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

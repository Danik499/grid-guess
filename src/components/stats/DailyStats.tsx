import { useDailyStats } from "../../hooks/useDailyStats";
import { dailyRounds, pointsFor, type RoundProgress } from "../../lib/daily";
import { beatShare, outcomeOf, type DayStats } from "../../lib/dailyStats";
import { formatCount, formatShare } from "../../lib/format";
import { OUTCOMES } from "./outcomes";
import { RoundBreakdown } from "./RoundBreakdown";
import { ScoreDistribution } from "./ScoreDistribution";

/** "How you compare": submits the day's result, then charts everyone's. */
export function DailyStats({
  day,
  rounds,
}: {
  day: string;
  rounds: RoundProgress[];
}) {
  const state = useDailyStats(day, rounds);
  const score = rounds.reduce((sum, r) => sum + pointsFor(r), 0);

  return (
    <section className="flex w-full max-w-xl flex-col items-center gap-4 px-1">
      <h2 className="font-caps text-ink-soft text-sm tracking-widest">
        How you compare
      </h2>
      {state.status === "loading" && (
        <p className="text-ink-soft flex h-32 items-center italic">
          Comparing with other players…
        </p>
      )}
      {state.status === "error" && (
        <p className="text-ink-soft italic">Stats are unavailable right now.</p>
      )}
      {state.status === "ready" &&
        (state.stats.players <= 1 ? (
          <p className="text-ink-soft italic">
            You’re the first to finish today. Check back later to see how
            others did.
          </p>
        ) : (
          <Charts stats={state.stats} score={score} rounds={rounds} />
        ))}
    </section>
  );
}

function Charts({
  stats,
  score,
  rounds,
}: {
  stats: DayStats;
  score: number;
  rounds: RoundProgress[];
}) {
  const others = stats.scores[score] - 1;
  return (
    <>
      <div className="flex w-full flex-col items-center gap-2">
        <p className="text-center">
          You beat{" "}
          <span className="font-semibold">{formatShare(beatShare(stats, score))}</span>{" "}
          of {formatCount(stats.players)} players
          {others > 0 && (
            <span className="text-ink-soft">
              {" "}
              · {formatCount(others)} also scored {score}
            </span>
          )}
        </p>
        <ScoreDistribution stats={stats} score={score} />
      </div>
      <RoundBreakdown stats={stats} mine={rounds.map(outcomeOf)} />
      <StatsTables stats={stats} />
    </>
  );
}

/** The same numbers as text, for screen readers and anyone who prefers them. */
function StatsTables({ stats }: { stats: DayStats }) {
  const cell = "border-rule border-b border-dashed px-2 py-0.5";
  return (
    <details className="text-ink-soft w-full text-sm">
      <summary className="cursor-pointer text-center">Show as table</summary>
      <div className="text-ink mt-2 flex flex-col gap-4 overflow-x-auto [font-variant-numeric:lining-nums]">
        <table className="mx-auto">
          <thead>
            <tr>
              <th className={`${cell} text-left`}>Score</th>
              <th className={`${cell} text-right`}>Players</th>
              <th className={`${cell} text-right`}>Share</th>
            </tr>
          </thead>
          <tbody>
            {stats.scores.map((count, s) => (
              <tr key={s}>
                <td className={cell}>{s}</td>
                <td className={`${cell} text-right`}>{formatCount(count)}</td>
                <td className={`${cell} text-right`}>
                  {formatShare(count / stats.players)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="mx-auto">
          <thead>
            <tr>
              <th className={`${cell} text-left`}>Round</th>
              {OUTCOMES.map(({ outcome, label }) => (
                <th key={outcome} className={`${cell} text-right`}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.rounds.map((counts, r) => {
              const total = counts.reduce((a, b) => a + b, 0) || 1;
              return (
                <tr key={r}>
                  <td className={`${cell} capitalize`}>
                    {r + 1} · {dailyRounds[r]}
                  </td>
                  {OUTCOMES.map(({ outcome }) => (
                    <td key={outcome} className={`${cell} text-right`}>
                      {formatShare(counts[outcome] / total)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

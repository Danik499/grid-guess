import { useDailyStats } from "../../hooks/useDailyStats";
import { pointsFor, type RoundProgress } from "../../lib/daily";
import { beatShare, outcomeOf, type DayStats } from "../../lib/dailyStats";
import { formatCount, formatShare } from "../../lib/format";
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
    // Large screens: the two charts side by side
    <section className="flex w-full max-w-xl flex-col items-center gap-4 px-1 lg:grid lg:max-w-6xl lg:grid-cols-2 lg:items-start lg:gap-x-16">
      <h2 className="font-caps text-ink-soft text-sm tracking-widest lg:col-span-2 lg:justify-self-center">
        How you compare
      </h2>
      {state.status === "loading" && (
        <p className="text-ink-soft flex h-32 items-center italic lg:col-span-2 lg:justify-self-center">
          Comparing with other players…
        </p>
      )}
      {state.status === "error" && (
        <p className="text-ink-soft italic lg:col-span-2 lg:justify-self-center">
          Stats are unavailable right now.
        </p>
      )}
      {state.status === "ready" &&
        (state.stats.players <= 1 ? (
          <p className="text-ink-soft italic lg:col-span-2 lg:justify-self-center">
            You’re the first to finish today. Check back later to see how others
            did.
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
          <span className="font-semibold">
            {formatShare(beatShare(stats, score))}
          </span>{" "}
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
    </>
  );
}

import { scaleLinear } from "d3";
import { formatCount, formatShare, pointsLabel } from "../../lib/format";
import type { DayStats } from "../../lib/dailyStats";
import { useChartHover } from "../../hooks/useChartHover";
import { ChartTooltip } from "./ChartTooltip";

/** How many players got each total, with the player's own bar picked out. */
export function ScoreDistribution({
  stats,
  score,
}: {
  stats: DayStats;
  score: number;
}) {
  const { active, chartProps, markProps } = useChartHover<number>();
  const { scores, players } = stats;
  const max = Math.max(...scores, 1);
  const mostCommon = scores.indexOf(max);
  // Round the top of the axis up to a tidy number; it grows as more people play.
  // Whole players only, so small days get 0, 1, 2 rather than 0.5 steps
  const y = scaleLinear().domain([0, max]).nice(3);
  const top = y.domain()[1];
  const yTicks = y.ticks(3).filter(Number.isInteger);
  const pct = (count: number) => `${(count / top) * 100}%`;

  return (
    <div
      className="relative w-full"
      role="img"
      aria-label={`Score distribution of ${formatCount(players)} players. Most scored ${mostCommon}; you scored ${score}.`}
      {...chartProps}
    >
      {/* Top padding leaves room for the "You" label and the axis title */}
      <div className="relative flex h-36 pt-7">
        <span className="text-ink-soft absolute top-0 left-0 text-xs leading-none">
          players
        </span>
        {/* Y axis: counts, centred on their gridlines */}
        <div className="text-ink-soft relative h-full w-9 shrink-0 text-xs [font-variant-numeric:lining-nums]">
          {yTicks.map((t) => (
            <span
              key={t}
              className="absolute right-1.5 translate-y-1/2 leading-none"
              style={{ bottom: pct(t) }}
            >
              {t.toLocaleString(undefined, { notation: "compact" })}
            </span>
          ))}
        </div>
        <div className="border-rule relative flex h-full flex-1 items-end gap-[2px] border-b">
          {/* Gridlines, painted under the bars; the border is the zero line */}
          {yTicks
            .filter((t) => t > 0)
            .map((t) => (
              <div
                key={t}
                className="bg-rule/35 absolute inset-x-0 h-px"
                style={{ bottom: pct(t) }}
              />
            ))}
          {active !== null && (
            // Just above the hovered bar, and above its "You" label
            <ChartTooltip
              x={(active + 0.5) / scores.length}
              bottom={`calc(${pct(scores[active])} + ${active === score ? 1.25 : 0.25}rem)`}
            >
              {pointsLabel(active)} · {formatCount(scores[active])}{" "}
              {scores[active] === 1 ? "player" : "players"} (
              {formatShare(scores[active] / players)})
            </ChartTooltip>
          )}
          {scores.map((count, s) => {
            const mine = s === score;
            const height = count ? `max(${pct(count)}, 2px)` : "0";
            return (
              <div
                key={s}
                className="relative flex h-full flex-1 cursor-default items-end"
                {...markProps(s)}
              >
                {mine && (
                  <span
                    className={`font-caps text-ink absolute text-xs leading-none whitespace-nowrap ${
                      // Kept inside the chart at either end
                      s === 0
                        ? "left-0"
                        : s === scores.length - 1
                          ? "right-0"
                          : "left-1/2 -translate-x-1/2"
                    }`}
                    style={{ bottom: `calc(${height} + 3px)` }}
                  >
                    You
                  </span>
                )}
                <div
                  className={`w-full rounded-t-[4px] ${mine ? "bg-grid" : "bg-rule"} ${active === s ? "opacity-75" : ""}`}
                  style={{ height }}
                />
              </div>
            );
          })}
        </div>
      </div>
      {/* Recessive axis: every third score */}
      <div className="text-ink-soft flex pt-0.5 text-xs [font-variant-numeric:lining-nums]">
        {/* Lines up with the y axis column */}
        <span className="w-9 shrink-0" />
        <div className="flex flex-1 gap-[2px]">
          {scores.map((_, s) => (
            <span key={s} className="flex-1 text-center">
              {s % 3 === 0 ? s : ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { dailyRounds } from "../../lib/daily";
import type { DayStats } from "../../lib/dailyStats";
import { formatCount, formatShare } from "../../lib/format";
import { ChartTooltip } from "./ChartTooltip";
import { OUTCOMES, labelOf } from "./outcomes";

// Narrower segments than this get no inline percentage
const MIN_LABEL_SHARE = 0.1;

export function OutcomeLegend() {
  return (
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
      {OUTCOMES.map(({ outcome, label, fill }) => (
        <span key={outcome} className="flex items-center gap-1.5">
          <span className={`size-3 rounded-[2px] ${fill}`} />
          {label}
        </span>
      ))}
    </div>
  );
}

/** One stacked bar per round: how everyone did, with the player's outcome ringed. */
export function RoundBreakdown({
  stats,
  mine,
}: {
  stats: DayStats;
  /** The player's outcome per round, in the API's format. */
  mine: number[];
}) {
  return (
    <div className="flex w-full flex-col gap-3">
      <OutcomeLegend />
      {stats.rounds.map((counts, r) => (
        <RoundBar
          key={r}
          title={`Round ${r + 1} · ${dailyRounds[r]}`}
          counts={counts}
          mine={mine[r]}
        />
      ))}
    </div>
  );
}

function RoundBar({
  title,
  counts,
  mine,
}: {
  title: string;
  counts: number[];
  mine: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  const segments = OUTCOMES.filter(({ outcome }) => counts[outcome] > 0);

  // Centre of each segment, for placing the tooltip
  let start = 0;
  const centres = new Map<number, number>();
  for (const { outcome } of segments) {
    const share = counts[outcome] / total;
    centres.set(outcome, start + share / 2);
    start += share;
  }
  const same = formatShare(counts[mine] / total);

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-caps capitalize">{title}</span>
        <span className="text-ink-soft text-right">
          you: <span className="text-ink">{labelOf(mine).toLowerCase()}</span>
          {" · "}
          {same} {mine ? "did too" : "missed it"}
        </span>
      </div>
      <div
        className="relative mt-1"
        role="img"
        aria-label={`${title}: ${segments
          .map(({ outcome, label }) => `${label} ${formatShare(counts[outcome] / total)}`)
          .join(", ")}. You: ${labelOf(mine)}.`}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      >
        {active !== null && (
          <ChartTooltip x={centres.get(active)!}>
            {labelOf(active)} · {formatShare(counts[active] / total)} (
            {formatCount(counts[active])})
          </ChartTooltip>
        )}
        <div className="flex h-6 gap-[2px]">
          {segments.map(({ outcome, fill, text }) => {
            const share = counts[outcome] / total;
            return (
              <div
                key={outcome}
                className={`flex min-w-[3px] cursor-default items-center justify-center text-xs first:rounded-l-[4px] last:rounded-r-[4px] [font-variant-numeric:lining-nums] ${fill} ${text} ${outcome === mine ? "ring-ink ring-offset-paper relative z-[1] ring-2 ring-offset-1" : ""} ${active === outcome ? "opacity-80" : ""}`}
                style={{ flexGrow: share, flexBasis: 0 }}
                onPointerEnter={() => setActive(outcome)}
                onClick={() => setActive(outcome)}
              >
                {share >= MIN_LABEL_SHARE && formatShare(share)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

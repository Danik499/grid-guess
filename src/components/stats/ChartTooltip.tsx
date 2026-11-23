import type { ReactNode } from "react";

/**
 * A label floating over a chart at `x` (0 = left edge, 1 = right edge),
 * with its bottom edge at `bottom` (CSS; default: just above the chart).
 * Shifting by the same fraction as `x` keeps it inside the chart at both ends.
 */
export function ChartTooltip({
  x,
  bottom = "calc(100% + 4px)",
  children,
}: {
  x: number;
  bottom?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="bg-ink text-paper pointer-events-none absolute z-10 rounded-[2px] px-2 py-0.5 text-sm whitespace-nowrap shadow"
      style={{
        left: `${x * 100}%`,
        bottom,
        transform: `translateX(${-x * 100}%)`,
      }}
    >
      {children}
    </div>
  );
}

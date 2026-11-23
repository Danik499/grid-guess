import { useEffect, useRef, useState, type PointerEvent } from "react";

/**
 * Which mark of a chart shows its tooltip.
 * Mouse: follows the pointer and clears when it leaves the chart.
 * Touch and pen: a tap shows it, tapping the same mark again hides it, and a
 * tap anywhere outside the chart (another chart included) hides it.
 */
export function useChartHover<T>() {
  const [active, setActive] = useState<T | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  // Click events don't reliably say what made them, so remember the press
  const lastPointer = useRef<string>("mouse");

  useEffect(() => {
    if (active === null) return;
    const onDown = (e: globalThis.PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [active]);

  const chartProps = {
    ref,
    onPointerDown: (e: PointerEvent) => {
      lastPointer.current = e.pointerType;
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === "mouse") setActive(null);
    },
  };

  const markProps = (value: T) => ({
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "mouse") setActive(value);
    },
    onClick: () => {
      // The mouse already showed it on hover
      if (lastPointer.current === "mouse") return;
      setActive((current) => (current === value ? null : value));
    },
  });

  return { active, chartProps, markProps };
}

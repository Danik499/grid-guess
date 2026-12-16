/** Outcomes in stacking order: found on try 1, 2, 3, then missed (0). */
export const OUTCOMES = [
  { outcome: 1, label: "1st try", fill: "bg-try-1", text: "text-paper" },
  { outcome: 2, label: "2nd try", fill: "bg-try-2", text: "text-paper" },
  { outcome: 3, label: "3rd try", fill: "bg-try-3", text: "text-ink" },
  { outcome: 0, label: "Missed", fill: "bg-wrong", text: "text-paper" },
];

export const labelOf = (outcome: number) =>
  OUTCOMES.find((o) => o.outcome === outcome)!.label;

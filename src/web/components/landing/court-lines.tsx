import { cn } from "@/lib/utils";

/*
 * Court markings at true proportions, in centimetres (BWF: 1340 × 610 doubles court).
 * Singles sidelines 46 in from the doubles sidelines; doubles long service line 76 from the baseline;
 * short service line 198 from the net; centre line runs from the short service line to the baseline.
 */
type Segment = [x1: number, y1: number, x2: number, y2: number];

export const FULL_COURT: Segment[] = [
  [0, 0, 1340, 0],
  [0, 610, 1340, 610],
  [0, 0, 0, 610],
  [1340, 0, 1340, 610],
  [0, 46, 1340, 46],
  [0, 564, 1340, 564],
  [76, 0, 76, 610],
  [1264, 0, 1264, 610],
  [472, 0, 472, 610],
  [868, 0, 868, 610],
  [0, 305, 472, 305],
  [868, 305, 1340, 305],
];

/** One half, portrait: baseline at the top, net at the bottom (drawn separately). */
const HALF_COURT: Segment[] = [
  [0, 0, 610, 0],
  [0, 0, 0, 670],
  [610, 0, 610, 670],
  [46, 0, 46, 670],
  [564, 0, 564, 670],
  [0, 76, 610, 76],
  [0, 472, 610, 472],
  [305, 0, 305, 472],
];

/** `flip` mirrors a half court vertically: net at the top, baseline at the bottom (the far side of the net). */
export function CourtLines({ variant, flip = false, className }: { variant: "full" | "half"; flip?: boolean; className?: string }) {
  const segments = variant === "full" ? FULL_COURT : HALF_COURT;
  const viewBox = variant === "full" ? "0 0 1340 610" : "0 0 610 670";
  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      overflow="visible"
      className={cn("pointer-events-none absolute inset-0 size-full text-line", flip && "-scale-y-100", className)}
    >
      {segments.map(([x1, y1, x2, y2]) => (
        <line
          key={`${x1}-${y1}-${x2}-${y2}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="currentColor"
          strokeWidth={variant === "full" ? 3 : 2}
          strokeLinecap="square"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

/** The net seen from above: a strip of mesh under a white tape, posts just outside the sidelines. */
export function Net({ orientation, className }: { orientation: "vertical" | "horizontal"; className?: string }) {
  const vertical = orientation === "vertical";
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute bg-court-deep",
        vertical ? "inset-y-[-2.5%] left-1/2 w-2.5 -translate-x-1/2" : "inset-x-0 h-3",
        className,
      )}
      style={{
        backgroundImage:
          "repeating-linear-gradient(0deg, oklch(1 0 0 / 0.32) 0 1px, transparent 1px 5px), repeating-linear-gradient(90deg, oklch(1 0 0 / 0.32) 0 1px, transparent 1px 5px)",
      }}
    >
      <span className={cn("absolute bg-line", vertical ? "inset-y-0 left-1/2 w-0.5 -translate-x-1/2" : "inset-x-0 top-0 h-0.5")} />
      <span className={cn("absolute size-2.5 rounded-full bg-line", vertical ? "top-0 left-1/2 -translate-x-1/2" : "hidden")} />
      <span className={cn("absolute size-2.5 rounded-full bg-line", vertical ? "bottom-0 left-1/2 -translate-x-1/2" : "hidden")} />
    </div>
  );
}

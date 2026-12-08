import { SKILL_LEVELS, type SkillLevel } from "@/lib/players/labels";
import { cn } from "@/lib/utils";

/*
 * Trình độ drawn as a court (spec "Sân đang chơi" #1, DESIGN.md Drawn Fact Rule). Each band adds one
 * real line of a half court in true BWF proportions; "Mới chơi" is already a whole court with its net.
 * Every band has the same colours: the drawing and the word tell bands apart, colour never ranks
 * anyone. Always decorative, always next to the level's name.
 */

/** 1 for "Mới chơi" up to 6 for "Thi đấu", the order the API uses for a match's level range. */
export function levelIndex(level: SkillLevel): number {
  return SKILL_LEVELS.findIndex((option) => option.value === level) + 1;
}

const LINE = { stroke: "var(--line)", strokeWidth: 1.75 } as const;

/** The lines each band adds over the one before, bottom (net) to top (back of the court). */
const ADDED_LINES = [
  "M10 40 H54", // Mới chơi+: short service line
  "M32 6 V40", // Trung bình: centre line
  "M10 11.5 H54", // Trung bình+: long service line for doubles
  "M13.3 6 V54 M50.7 6 V54", // Khá: singles sidelines, the half court is complete
];

function HalfCourt({ level, tentative }: { level: number; tentative: boolean }) {
  return (
    <>
      <path d="M10 54 V6 H54 V54" fill="none" stroke="var(--line)" strokeWidth={1.75} strokeLinecap="square" />
      <path d="M5 54 H59" stroke="var(--line)" strokeWidth={3.5} />
      <circle cx={5} cy={54} r={2.2} fill="var(--line)" />
      <circle cx={59} cy={54} r={2.2} fill="var(--line)" />
      {ADDED_LINES.slice(0, level - 1).map((d) => (
        <path key={d} d={d} {...LINE} strokeDasharray={tentative ? "3 3" : undefined} />
      ))}
    </>
  );
}

/** "Thi đấu": the whole court, both sides of the net. */
function FullCourt({ tentative }: { tentative: boolean }) {
  return (
    <>
      <g stroke="var(--line)" strokeWidth={1.3} fill="none" strokeLinecap="square">
        <rect x={19.25} y={4} width={25.5} height={56} />
        <path
          d="M19.25 7.2 H44.75 M19.25 56.8 H44.75 M19.25 23.7 H44.75 M19.25 40.3 H44.75 M32 4 V23.7 M32 40.3 V60 M21.2 4 V60 M42.8 4 V60"
          strokeDasharray={tentative ? "2.5 2.5" : undefined}
        />
      </g>
      <path d="M15.5 32 H48.5" stroke="var(--line)" strokeWidth={3} />
      <circle cx={15.5} cy={32} r={2} fill="var(--line)" />
      <circle cx={48.5} cy={32} r={2} fill="var(--line)" />
    </>
  );
}

/**
 * The insignia, from 40px up (below that the lines clog: use LevelRuler). `tentative` draws the added
 * lines dashed while the level is still self-assessed with too little post-match feedback
 * (skillConfidence NEW), which is what the words beside it already say.
 */
export function LevelInsignia({
  level,
  tentative = false,
  size = 56,
  className,
}: {
  level: SkillLevel;
  tentative?: boolean;
  size?: number;
  className?: string;
}) {
  const index = levelIndex(level);
  if (index < 1) return null;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-level={index}
      className={cn("block shrink-0", className)}
    >
      <rect width={64} height={64} fill="var(--court)" />
      {index === SKILL_LEVELS.length ? <FullCourt tentative={tentative} /> : <HalfCourt level={index} tentative={tentative} />}
    </svg>
  );
}

/**
 * Six cells for a match's level range, for match cards and fact rows: the cells inside the range are
 * filled, the others only outlined. It adds no text, so the range's words beside it read as before.
 */
export function LevelRuler({ min, max, className }: { min: number; max: number; className?: string }) {
  return (
    <span aria-hidden="true" data-testid="level-ruler" className={cn("inline-flex shrink-0 gap-0.5 align-middle", className)}>
      {SKILL_LEVELS.map((option, i) => {
        const on = i + 1 >= min && i + 1 <= max;
        return (
          <i
            key={option.value}
            data-on={on || undefined}
            className={cn("block h-2 w-2.5 border", on ? "border-court bg-court" : "border-input bg-card")}
          />
        );
      })}
    </span>
  );
}

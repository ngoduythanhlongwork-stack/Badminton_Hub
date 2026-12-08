import type { AvatarPreset } from "@/lib/players/avatars";

/*
 * The eight drawn avatars on a 48 grid (D-27). Backgrounds come only from court, court-deep, floor,
 * ink and card; yellow only on the shuttle's cork. No ids inside, so any number can share a page.
 */

const SHUTTLE = (
  <>
    <path d="M9.2 16.6 5 3.6h14l-4.2 13" fill="none" stroke="var(--ink)" strokeWidth={1.6} strokeLinejoin="round" />
    <path d="M9.6 3.6 10.9 16M12 3.6V16M14.4 3.6 13.1 16M6.6 8.4h10.8" stroke="var(--ink)" strokeWidth={1.1} fill="none" />
    <path d="M8.6 16.4h6.8a3.4 3.4 0 0 1-6.8 0Z" fill="var(--shuttle)" stroke="var(--ink)" strokeWidth={1.2} />
  </>
);

const ART: Record<AvatarPreset, React.ReactNode> = {
  "preset:racket": (
    <>
      <rect width={48} height={48} fill="var(--court)" />
      {/* Strings drawn in the head's own (rotated) frame, each ending on the rim: no clip path needed. */}
      <path
        transform="rotate(-35 20 18)"
        d="M12.7 12 H27.3 M11.5 18 H28.5 M12.7 24 H27.3 M15.5 8.1 V27.9 M20 6.5 V29.5 M24.5 8.1 V27.9"
        stroke="var(--court-muted)"
        strokeWidth={1}
      />
      <ellipse cx={20} cy={18} rx={9} ry={12} transform="rotate(-35 20 18)" fill="none" stroke="var(--line)" strokeWidth={2.5} />
      <path d="M27 27.8 L36 40" stroke="var(--line)" strokeWidth={4} strokeLinecap="square" />
    </>
  ),
  "preset:shuttle": (
    <>
      <rect width={48} height={48} fill="var(--floor)" />
      <g transform="translate(6 5) scale(1.5)">{SHUTTLE}</g>
    </>
  ),
  "preset:net": (
    <>
      <rect width={48} height={48} fill="var(--court-deep)" />
      <path
        d="M7 22 H41 M7 26 H41 M7 30 H41 M10 19 V33 M14 19 V33 M18 19 V33 M22 19 V33 M26 19 V33 M30 19 V33 M34 19 V33 M38 19 V33"
        stroke="var(--line)"
        strokeOpacity={0.45}
        strokeWidth={1}
      />
      <path d="M5 19 H43" stroke="var(--line)" strokeWidth={2.5} />
      <path d="M5 12 V36 M43 12 V36" stroke="var(--line)" strokeWidth={2} />
      <circle cx={5} cy={12} r={2.5} fill="var(--line)" />
      <circle cx={43} cy={12} r={2.5} fill="var(--line)" />
      <path d="M0 42 H48" stroke="var(--line)" strokeWidth={2} />
    </>
  ),
  "preset:service-box": (
    <>
      <rect width={48} height={48} fill="var(--court)" />
      <path d="M0 30 H48 M24 0 V30 M6 0 V48" stroke="var(--line)" strokeWidth={3} strokeLinecap="square" fill="none" />
    </>
  ),
  "preset:flight": (
    <>
      <rect width={48} height={48} fill="var(--ink)" />
      <path d="M6 42 Q 16 4 40 14" fill="none" stroke="var(--line)" strokeWidth={2.5} strokeDasharray="2 6" strokeLinecap="round" />
      <circle cx={40} cy={14} r={4} fill="var(--shuttle)" />
    </>
  ),
  "preset:smash": (
    <>
      <rect x={0.5} y={0.5} width={47} height={47} fill="var(--card)" stroke="var(--border)" />
      <path d="M5 9 L14 15 M4 18 L12 21 M13 4 L19 11" stroke="var(--court)" strokeWidth={2.5} strokeLinecap="square" />
      <g transform="translate(27 26) rotate(-35) scale(1.35) translate(-12 -11)">{SHUTTLE}</g>
    </>
  ),
  "preset:shoe": (
    <>
      <rect width={48} height={48} fill="var(--court-deep)" />
      <path
        d="M6 34 L6 27 L12 18 L20 16 L27 24 Q33 28 42 29 L42 34 Z"
        fill="none"
        stroke="var(--line)"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <path d="M5 38 H43" stroke="var(--line)" strokeWidth={3} strokeLinecap="square" />
      <path d="M15 20 L19 23 M18 18 L22 21.5 M21 21 L25 24" stroke="var(--court-muted)" strokeWidth={1.6} strokeLinecap="square" />
    </>
  ),
  "preset:scoreboard": (
    <>
      <rect width={48} height={48} fill="var(--floor)" />
      <rect x={5} y={10} width={38} height={30} fill="var(--court-deep)" />
      <rect x={8} y={13} width={15} height={24} fill="var(--court)" />
      <rect x={25} y={13} width={15} height={24} fill="var(--court)" />
      {/* Blank flip cards: a drawn score would read like a fact about the player, next to the real "Đã chơi" board. */}
      <path d="M8 25 H40" stroke="var(--court-deep)" strokeWidth={1} />
      <rect x={12} y={7} width={4} height={5} fill="var(--ink)" />
      <rect x={32} y={7} width={4} height={5} fill="var(--ink)" />
    </>
  ),
};

export function AvatarArt({ preset, className }: { preset: AvatarPreset; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" data-avatar={preset} className={className}>
      {ART[preset]}
    </svg>
  );
}

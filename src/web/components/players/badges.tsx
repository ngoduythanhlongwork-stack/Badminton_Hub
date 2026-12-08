import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { BADGES, earnedOn, progressText, type Badge, type BadgeCode } from "@/lib/players/badges";
import { cn } from "@/lib/utils";

/*
 * Play badges (D-26) as signs on a court wall: an earned one is a court-green plate with a white
 * frame; one not earned yet is the same drawing in a dashed outline with "Chưa có" and its progress,
 * never greyed out. No points, no ranking, no comparison: a card speaks only about its owner.
 */

function Motif({ code, ink }: { code: BadgeCode; ink: string }) {
  switch (code) {
    case "FIRST_MATCH":
      return (
        <g transform="translate(26 24) scale(2.8)">
          <path d="M9.2 16.6 5 3.6h14l-4.2 13" fill="none" stroke={ink} strokeWidth={1.1} strokeLinejoin="round" />
          <path d="M9.6 3.6 10.9 16M12 3.6V16M14.4 3.6 13.1 16M6.6 8.4h10.8" stroke={ink} strokeWidth={1} fill="none" />
          <path d="M8.6 16.4h6.8a3.4 3.4 0 0 1-6.8 0Z" fill="var(--shuttle)" stroke={ink} strokeWidth={1} />
        </g>
      );
    case "PRESENT_10":
      return (
        <>
          <g
            transform="translate(30 26) scale(2.5)"
            fill="none"
            stroke={ink}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 2v4" />
            <path d="M16 2v4" />
            <rect width={18} height={18} x={3} y={4} rx={2} />
            <path d="M3 10h18" />
          </g>
          <text x={60} y={76} textAnchor="middle" fontWeight={700} fontSize={24} fill={ink} className="font-display">
            10
          </text>
        </>
      );
    case "NEW_PARTNERS":
      return (
        <>
          {[-45, 45].map((angle) => (
            <g key={angle} transform={`translate(60 60) rotate(${angle})`} stroke={ink} strokeWidth={3} fill="none">
              <ellipse cx={0} cy={-22} rx={11} ry={15} />
              <path d="M0 -7 V30" strokeLinecap="square" />
            </g>
          ))}
        </>
      );
    case "STEADY_HOST":
      return (
        <g fill="none" stroke={ink} strokeWidth={2.5}>
          <rect x={26} y={30} width={30} height={24} />
          <rect x={64} y={30} width={30} height={24} />
          <rect x={26} y={62} width={30} height={24} />
          <rect x={64} y={62} width={30} height={24} />
        </g>
      );
  }
}

function Plate({ badge, size }: { badge: Badge; size: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" focusable="false" className="block shrink-0">
      {badge.earned ? (
        <>
          <rect width={120} height={120} fill="var(--court)" />
          <rect x={9} y={9} width={102} height={102} fill="none" stroke="var(--line)" strokeWidth={2} />
          <Motif code={badge.code} ink="var(--line)" />
        </>
      ) : (
        <>
          <rect x={1} y={1} width={118} height={118} fill="var(--card)" stroke="var(--input)" strokeWidth={2} strokeDasharray="6 5" />
          <Motif code={badge.code} ink="var(--ink-muted)" />
        </>
      )}
    </svg>
  );
}

function BadgeCard({ badge, own }: { badge: Badge; own: boolean }) {
  const info = BADGES[badge.code];
  return (
    <li
      className={cn("flex items-start gap-4 bg-card p-4", badge.earned ? "border-2 border-court" : "border-2 border-dashed border-input")}
    >
      <Plate badge={badge} size={72} />
      <div className="min-w-0 space-y-1">
        <h3 className="font-display text-[1.375rem] leading-tight font-bold text-ink">{info.name}</h3>
        {own && <p className="text-sm leading-snug text-ink-muted">{info.condition}</p>}
        {badge.earned ? (
          <p className="flex items-center gap-1.5 text-sm font-semibold text-court">
            <Check className="size-4 shrink-0" strokeWidth={3} aria-hidden="true" />
            {badge.earnedAt ? `Đạt ngày ${earnedOn(badge.earnedAt)}` : "Đã đạt"}
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="border border-dashed border-ink-muted px-1.5 py-px font-semibold text-ink">Chưa có</span>
            <span className="text-ink-muted tabular-nums">{progressText(badge)}</span>
          </p>
        )}
      </div>
    </li>
  );
}

/**
 * The badges section. On the owner's profile, all four with progress (`own`); on a public profile,
 * only the earned ones the API sent, and nothing at all when there are none.
 */
export function BadgeSection({ badges, own, intro }: { badges: Badge[] | null; own: boolean; intro?: ReactNode }) {
  if (!own && (!badges || badges.length === 0)) return null;
  return (
    <section aria-labelledby="badges-heading" className="space-y-3">
      <h2 id="badges-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
        Huy hiệu sân
      </h2>
      {intro}
      {badges ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {badges.map((badge) => (
            <BadgeCard key={badge.code} badge={badge} own={own} />
          ))}
        </ul>
      ) : (
        <p className="text-[0.9375rem] text-ink-muted">Chưa đọc được huy hiệu lúc này. Tải lại trang sau ít phút.</p>
      )}
    </section>
  );
}

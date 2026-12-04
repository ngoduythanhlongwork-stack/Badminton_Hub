import { Check, MapPin, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DemoMatch } from "./demo-matches";

/**
 * A match laid on the court like a floor sticker: square corners, white, facts first.
 * `featured` adds the plain-word reasons and the Host's record, as a recommended match shows them.
 */
export function MatchTile({ match, featured = false, className }: { match: DemoMatch; featured?: boolean; className?: string }) {
  if (!featured) {
    return (
      <div className={cn("bg-card p-3.5 text-card-foreground", className)}>
        <p className="font-display text-2xl leading-none font-bold whitespace-nowrap tabular-nums">
          {match.start}
          <span className="text-ink-muted">–{match.end}</span>
        </p>
        <p className="mt-2 truncate text-sm font-semibold">
          {match.district} <span className="font-normal text-ink-muted">· {match.distance}</span>
        </p>
        <p className="mt-0.5 truncate text-sm">
          {match.format} · {match.level}
        </p>
        <p className="mt-2.5 flex items-center justify-between gap-2 text-sm">
          <span className="bg-shuttle px-1.5 py-0.5 font-semibold text-shuttle-ink">
            Còn {match.openSlots}/{match.capacity} chỗ
          </span>
          <span className="font-semibold whitespace-nowrap">{match.feePerPerson}</span>
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative bg-card p-4 text-card-foreground outline-3 outline-shuttle sm:p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="font-display text-[2rem] leading-none font-bold whitespace-nowrap tabular-nums sm:text-4xl">
          {match.start}
          <span className="text-ink-muted">–{match.end}</span>
        </p>
        <p className="bg-shuttle px-2 py-1 text-sm leading-none font-semibold text-shuttle-ink">
          Còn {match.openSlots}/{match.capacity} chỗ
        </p>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[0.9375rem] font-semibold">
        <MapPin className="size-4 shrink-0 text-court" aria-hidden="true" />
        {match.district}
        <span className="font-normal text-ink-muted">· cách {match.distance}</span>
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem]">
        <Users className="size-4 shrink-0 text-court" aria-hidden="true" />
        {match.format} · {match.level}
      </p>
      <p className="mt-1 pl-[1.375rem] text-[0.9375rem]">
        <span className="font-semibold">{match.feePerPerson}</span>
        <span className="text-ink-muted">/người</span>
      </p>
      <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Lý do gợi ý">
        {match.reasons.map((reason) => (
          <li key={reason} className="inline-flex items-center gap-1 bg-floor px-2 py-1 text-sm font-medium text-court">
            <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />
            {reason}
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-border pt-2.5 text-sm text-ink-muted">
        Host <span className="font-semibold text-ink">{match.host}</span> · {match.hostRecord}
      </p>
    </div>
  );
}

/**
 * The featured match at reading size, each reason set beside the plain-word explanation of where it comes from.
 * `explanations` is keyed by the reason label.
 */
export function ExplainedMatchTile({ match, explanations }: { match: DemoMatch; explanations: Record<string, string> }) {
  return (
    <div className="relative bg-card p-5 text-card-foreground outline-3 outline-shuttle sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-display text-[2.5rem] leading-none font-bold whitespace-nowrap tabular-nums sm:text-5xl">
          {match.start}
          <span className="text-ink-muted">–{match.end}</span>
        </p>
        <p className="bg-shuttle px-2 py-1 text-sm leading-none font-semibold text-shuttle-ink">
          Còn {match.openSlots}/{match.capacity} chỗ
        </p>
      </div>
      <p className="mt-3 text-[0.9375rem]">
        <span className="font-semibold">{match.district}</span> · {match.format} · {match.level} ·{" "}
        <span className="font-semibold">{match.feePerPerson}</span>/người
      </p>
      <ul className="mt-6 border-t border-border" aria-label="Lý do gợi ý">
        {match.reasons.map((reason) => (
          <li key={reason} className="grid gap-2 border-b border-border py-4 sm:grid-cols-[15.5rem_1fr] sm:items-start sm:gap-6">
            <span className="inline-flex w-fit items-center gap-1.5 bg-floor px-2.5 py-1.5 font-semibold text-court">
              <Check className="size-4 shrink-0" strokeWidth={3} aria-hidden="true" />
              {reason}
            </span>
            <span className="leading-relaxed text-ink">{explanations[reason]}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-ink-muted">
        Host <span className="font-semibold text-ink">{match.host}</span> · {match.hostRecord}
      </p>
    </div>
  );
}

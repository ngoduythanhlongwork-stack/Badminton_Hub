import Link from "next/link";
import { formatMatchTime } from "@/lib/format/datetime";
import { formatMoney } from "@/lib/format/money";
import { JOIN_MODE, levelRange, openSlots, feeText, type Match } from "@/lib/matches/labels";
import { LevelRuler } from "@/components/players/level-insignia";
import { FORMATS, labelOf, PLAY_STYLES } from "@/lib/players/labels";

/*
 * Everything a player weighs before joining, as a ruled list on white (plan F5, MatchFacts). The
 * time is the venue's, with its zone named when it is not Vietnam's, so a visitor abroad cannot
 * misread it. The address is text: no map until a provider is chosen.
 */
export function MatchFacts({ match }: { match: Match }) {
  // How to join and what to pay only matter while someone still can; a cancelled match keeps the plain facts.
  const joinable = match.status === "OPEN" || match.status === "FULL";
  const open = openSlots(match);
  const rows: { term: string; value: React.ReactNode }[] = [
    {
      term: "Thời gian",
      value: (
        <>
          <span className="font-semibold tabular-nums">{formatMatchTime(match.startAt, match.endAt, match.venue.timeZone)}</span>
          {match.venue.timeZone !== "Asia/Ho_Chi_Minh" && (
            <span className="block text-sm text-ink-muted">Giờ tại sân ({match.venue.timeZone})</span>
          )}
        </>
      ),
    },
    {
      term: "Sân",
      value: (
        <>
          <Link href={`/venues/${match.venue.id}`} className="font-semibold text-court underline underline-offset-4 hover:text-court-deep">
            {match.venue.name}
          </Link>
          {match.venue.court && <span className="text-ink-muted"> · {match.venue.court}</span>}
          <span className="block text-sm text-ink-muted">
            {match.venue.address}
            {match.venue.address && match.venue.area ? ", " : ""}
            {match.venue.area}
          </span>
        </>
      ),
    },
    {
      term: "Trình độ",
      value: (
        <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <LevelRuler min={match.minLevel} max={match.maxLevel} />
          {levelRange(match.minLevel, match.maxLevel)}
        </span>
      ),
    },
    {
      term: "Thể thức",
      value: `${labelOf(FORMATS, match.format)} · ${labelOf(PLAY_STYLES, match.style)}`,
    },
    {
      term: "Chỗ",
      value: (
        <span className="tabular-nums">
          {match.occupied}/{match.capacity} người
          {match.hostPlays ? " (tính cả Host)" : ""}
          {match.status === "OPEN" && open > 0 && (
            <>
              {" · "}
              <span className="font-semibold">còn {open} chỗ</span>
            </>
          )}
        </span>
      ),
    },
    {
      term: "Phí",
      value: (
        <>
          <span className="font-semibold">{feeText(match)}</span>
          {match.depositMinor > 0 && (
            <span className="block text-sm text-ink-muted">
              {joinable
                ? `Cần chuyển cọc ${formatMoney(match.depositMinor, match.currency)} cho Host để giữ chỗ.`
                : `Cọc ${formatMoney(match.depositMinor, match.currency)}.`}
            </span>
          )}
          {/* A fee without a deposit: the place is taken at once and the money goes to the Host before the start (F8 shape). */}
          {match.feeMinor > 0 && match.depositMinor === 0 && (
            <span className="block text-sm text-ink-muted">Không cần cọc. Chuyển phí cho Host trước giờ chơi.</span>
          )}
        </>
      ),
    },
    {
      term: "Cách tham gia",
      value: (
        // What the mode means for this player is said once, in the join panel beside the facts (F6).
        <span className="font-semibold">{JOIN_MODE[match.joinMode].label}</span>
      ),
    },
  ];
  return (
    <dl data-testid="match-facts" className="border border-border bg-card">
      {rows.map((row) => (
        <div
          key={row.term}
          className="grid gap-1 border-b border-border p-4 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4 sm:px-5"
        >
          <dt className="text-sm font-medium text-ink-muted">{row.term}</dt>
          <dd className="min-w-0 text-[0.9375rem] [overflow-wrap:anywhere] text-ink">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

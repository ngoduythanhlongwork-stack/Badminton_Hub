import { SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatMoney } from "@/lib/format/money";
import { activeFilterCount, matchesHref, currentWhens, timeRanges, type MatchFilters, type When } from "@/lib/matches/filters";
import { levelLabel, levelRange } from "@/lib/matches/labels";
import { FORMATS, labelOf, SKILL_LEVELS } from "@/lib/players/labels";
import { cn } from "@/lib/utils";

const WHEN: { value: When; label: string }[] = [
  { value: "today", label: "Hôm nay" },
  { value: "tomorrow", label: "Ngày mai" },
  { value: "weekend", label: "Cuối tuần" },
  { value: "all", label: "Tất cả" },
];

/** Fee ceilings a player actually thinks in; free-text money on a phone is slow and error-prone. */
const FEE_CEILINGS = [0, 50_000, 80_000, 100_000, 150_000];

const CHIP = "inline-flex min-h-11 items-center px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors";

/*
 * The answer to "tối nay có kèo nào" is one tap away: time chips are always on screen. The other
 * filters sit in a panel behind "Bộ lọc (n)" (shape, F5). Everything is a link or a GET form, so the
 * URL is the state and the page works before JavaScript loads.
 */
export function TimeChips({ filters, now }: { filters: MatchFilters; now: Date }) {
  const ranges = timeRanges(now);
  const active = currentWhens(filters, now);
  return (
    <nav aria-label="Thời gian">
      {/* Four equal cells on a phone, so the current chip is never scrolled out of sight. */}
      <ul className="grid grid-cols-4 gap-1.5 sm:flex sm:gap-2">
        {WHEN.map((chip) => {
          const range = chip.value === "all" ? { from: undefined, to: undefined } : ranges[chip.value];
          const current = active.includes(chip.value);
          return (
            <li key={chip.value} className="min-w-0 sm:shrink-0">
              <Link
                href={matchesHref(filters, range)}
                aria-current={current ? "true" : undefined}
                className={cn(
                  CHIP,
                  "w-full justify-center max-sm:px-1 max-sm:text-[0.875rem]",
                  current ? "bg-court text-court-ink" : "border border-input bg-card text-ink hover:border-ink-muted",
                )}
              >
                {chip.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Select({
  label,
  name,
  value,
  children,
}: {
  label: string;
  name: string;
  value: string | number | undefined;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="block text-[0.9375rem] font-semibold text-ink">{label}</span>
      <select
        name={name}
        defaultValue={value ?? ""}
        className="h-12 w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-ink transition-colors hover:border-ink-muted"
      >
        {children}
      </select>
    </label>
  );
}

/** What is set, each removable in one tap, so a narrowed list never hides why it is short. */
function ActiveFilters({ filters }: { filters: MatchFilters }) {
  const chips: { label: string; clear: Partial<MatchFilters> }[] = [];
  if (filters.area) chips.push({ label: filters.area, clear: { area: undefined } });
  if (filters.format)
    chips.push({
      label: labelOf(FORMATS, filters.format) ?? filters.format,
      clear: { format: undefined },
    });
  if (filters.minLevel || filters.maxLevel) {
    chips.push({
      label: levelRange(filters.minLevel ?? 1, filters.maxLevel ?? SKILL_LEVELS.length),
      clear: { minLevel: undefined, maxLevel: undefined },
    });
  }
  if (filters.maxCostMinor !== undefined) {
    chips.push({
      label: filters.maxCostMinor === 0 ? "Miễn phí" : `Đến ${formatMoney(filters.maxCostMinor, "VND")}`,
      clear: { maxCostMinor: undefined },
    });
  }
  if (chips.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Bộ lọc đang dùng">
      {chips.map((chip) => (
        <li key={chip.label}>
          <Link
            href={matchesHref(filters, chip.clear)}
            className="inline-flex min-h-9 items-center gap-1.5 bg-floor px-2.5 text-sm font-semibold text-ink hover:text-court-deep"
          >
            {chip.label}
            <X className="size-4" aria-hidden="true" />
            <span className="sr-only">: bỏ lọc</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function FilterPanel({ filters, areas, myLevel }: { filters: MatchFilters; areas: string[]; myLevel: number | null }) {
  const count = activeFilterCount(filters);
  // A shared link can name an area no venue lists any more; keep it selectable so the form does not drop it.
  const areaOptions = filters.area && !areas.includes(filters.area) ? [filters.area, ...areas] : areas;
  return (
    <div className="space-y-3">
      <details className="group border border-border bg-card open:border-ink-muted">
        <summary className={cn(CHIP, "w-full cursor-pointer list-none gap-2 [&::-webkit-details-marker]:hidden")}>
          <SlidersHorizontal className="size-5 shrink-0 text-court" aria-hidden="true" />
          Bộ lọc{count > 0 ? ` (${count})` : ""}
          {/* Once something is set, the chips below say what; the hint would only crowd the row. */}
          {count === 0 && (
            <span className="ml-auto min-w-0 truncate text-sm font-normal text-ink-muted group-open:hidden">
              Khu vực, thể thức, trình độ, phí
            </span>
          )}
        </summary>
        <form action="/matches" method="get" className="space-y-5 border-t border-border p-4 sm:p-5">
          {filters.from && <input type="hidden" name="from" value={filters.from} />}
          {filters.to && <input type="hidden" name="to" value={filters.to} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Select label="Khu vực" name="area" value={filters.area}>
              <option value="">Mọi khu vực</option>
              {areaOptions.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </Select>
            <Select label="Thể thức" name="format" value={filters.format}>
              <option value="">Mọi thể thức</option>
              {FORMATS.map((format) => (
                <option key={format.value} value={format.value}>
                  {format.label}
                </option>
              ))}
            </Select>
            <Select label="Trình độ từ" name="minLevel" value={filters.minLevel}>
              <option value="">Thấp nhất</option>
              {SKILL_LEVELS.map((level, index) => (
                <option key={level.value} value={index + 1}>
                  {level.label}
                </option>
              ))}
            </Select>
            <Select label="Đến" name="maxLevel" value={filters.maxLevel}>
              <option value="">Cao nhất</option>
              {SKILL_LEVELS.map((level, index) => (
                <option key={level.value} value={index + 1}>
                  {level.label}
                </option>
              ))}
            </Select>
            <Select label="Phí mỗi người" name="maxCostMinor" value={filters.maxCostMinor}>
              <option value="">Mọi mức phí</option>
              {FEE_CEILINGS.map((fee) => (
                <option key={fee} value={fee}>
                  {fee === 0 ? "Miễn phí" : `Đến ${formatMoney(fee, "VND")}`}
                </option>
              ))}
            </Select>
          </div>
          {myLevel && (
            <p className="text-[0.9375rem] text-ink-muted">
              Nhanh:{" "}
              <Link
                href={matchesHref(filters, {
                  minLevel: myLevel,
                  maxLevel: myLevel,
                })}
                className="font-semibold text-court underline underline-offset-4 hover:text-court-deep"
              >
                Hợp trình độ của tôi ({levelLabel(myLevel)})
              </Link>
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <Link href={matchesHref({ from: filters.from, to: filters.to }, {})} className={buttonVariants({ variant: "outline" })}>
              Xoá bộ lọc
            </Link>
            <Button type="submit" variant="court" className="sm:min-w-40">
              Áp dụng
            </Button>
          </div>
        </form>
      </details>
      <ActiveFilters filters={filters} />
    </div>
  );
}

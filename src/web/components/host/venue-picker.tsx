import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Venue } from "@/lib/venues/data";
import { cn } from "@/lib/utils";

/*
 * The first step of drawing up a match: the venue, because it decides the courts and the clock the
 * times are written in. Venues are found by area (the API filters by the exact area name, so the
 * field suggests the names in use). A plain GET form: the area stays in the URL and the back button works.
 */
export function VenuePicker({
  action,
  area,
  areas,
  venues,
  hrefFor,
}: {
  /** Where the search goes: the page this picker is on. */
  action: string;
  area: string;
  areas: string[];
  /** null before a search. */
  venues: Venue[] | null;
  hrefFor: (venueId: string) => string;
}) {
  const id = "venue-picker";
  return (
    <section aria-labelledby={`${id}-heading`} className="max-w-[48rem] space-y-5">
      <div className="space-y-1">
        <h2 id={`${id}-heading`} className="font-display text-[1.875rem] leading-none font-bold text-ink">
          Chọn sân
        </h2>
        <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
          Chọn sân bạn đã đặt. Số sân và giờ của kèo lấy theo sân này.
        </p>
      </div>
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-2">
          <Label htmlFor={`${id}-area`}>Khu vực</Label>
          <Input id={`${id}-area`} name="area" defaultValue={area} list={`${id}-areas`} maxLength={120} autoComplete="off" required />
          <datalist id={`${id}-areas`}>
            {areas.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>
        <Button type="submit" variant="court" className="max-sm:w-full">
          <Search aria-hidden="true" />
          Tìm sân
        </Button>
      </form>

      {venues && venues.length > 0 && (
        <ul aria-label="Sân trong khu vực" className="space-y-2">
          {venues.map((venue) => (
            <li
              key={venue.id}
              className="flex flex-col gap-3 border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-semibold [overflow-wrap:anywhere] text-ink">{venue.name}</p>
                <p className="text-sm leading-snug [overflow-wrap:anywhere] text-ink-muted">
                  {venue.address}
                  {venue.courts.length > 0 && ` · ${venue.courts.length} sân`}
                </p>
              </div>
              <Link href={hrefFor(venue.id)} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:w-full")}>
                Chọn sân<span className="sr-only"> {venue.name}</span>
                <ArrowRight aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {venues && venues.length === 0 && (
        <div className="border border-border bg-card p-4 sm:p-5">
          <p className="font-semibold text-ink">Chưa có sân nào ở khu vực &ldquo;{area}&rdquo;</p>
          <p className="mt-1 text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Tên khu vực cần khớp đúng như trong gợi ý, ví dụ &ldquo;Quận 10&rdquo;. Nếu sân bạn đặt chưa có trên Badminton Hub, kèo chưa thể
            đăng ở sân đó.
          </p>
        </div>
      )}
    </section>
  );
}

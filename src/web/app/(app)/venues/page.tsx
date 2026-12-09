import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TextLink } from "@/components/form/text-link";
import { ApiError } from "@/lib/api/errors";
import { getVenueAreas } from "@/lib/players/current";
import { searchVenues } from "@/lib/venues/data";
import { venuePrice } from "@/lib/venues/labels";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/app/page-title";

export const metadata: Metadata = { title: "Sân · Badminton Hub" };

type SearchParams = Promise<{
  area?: string | string[];
  cursor?: string | string[];
}>;

const CHIP = "inline-flex min-h-11 items-center px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors";

function one(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

/*
 * Published venues (plan F5): where people play, so a player can pick an area and see its matches.
 * Areas are links (one tap on a phone); the list pages with the API's cursor.
 */
export default async function VenuesPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const area = one(params.area);
  const cursor = one(params.cursor);
  // A mangled link (an old cursor, a garbled area) is refused by the API: start the list over instead of an error page.
  const [page, areas] = await Promise.all([
    searchVenues(area, cursor).catch((error) => {
      if (error instanceof ApiError && error.status === 400) redirect("/venues");
      throw error;
    }),
    getVenueAreas(),
  ]);
  const href = (patch: { area?: string; cursor?: string }) => {
    const search = new URLSearchParams(Object.entries(patch).filter((entry): entry is [string, string] => Boolean(entry[1])));
    return search.size ? `/venues?${search}` : "/venues";
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        {/* On a phone the chosen area chip can sit off screen, so the heading names it. */}
        <PageTitle className="[overflow-wrap:anywhere]">{area ? `Sân ở ${area}` : "Sân"}</PageTitle>
        <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink-muted">
          Các sân đã được đăng trên Badminton Hub. Chọn một sân để xem địa chỉ, giờ mở cửa và kèo trong khu vực.
        </p>
      </div>
      {areas.length > 0 && (
        <nav aria-label="Khu vực">
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {[undefined, ...areas].map((item) => {
              const current = item === area;
              return (
                <li key={item ?? "all"} className="shrink-0">
                  <Link
                    href={href({ area: item })}
                    aria-current={current ? "true" : undefined}
                    className={cn(
                      CHIP,
                      current ? "bg-court text-court-ink" : "border border-input bg-card text-ink hover:border-ink-muted",
                    )}
                  >
                    {item ?? "Tất cả"}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      {page.items.length > 0 ? (
        <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {page.items.map((venue) => {
            const price = venuePrice(venue.price);
            return (
              <li key={venue.id} className="flex">
                <article className="relative flex w-full min-w-0 flex-col border border-border bg-card p-4 hover:border-ink-muted">
                  <h2 className="font-display text-[1.375rem] leading-tight font-bold [overflow-wrap:anywhere] text-ink">
                    <Link
                      href={`/venues/${venue.id}`}
                      className="after:absolute after:inset-0 after:content-[''] hover:underline hover:underline-offset-4"
                    >
                      {venue.name}
                    </Link>
                  </h2>
                  <p className="mt-2 flex min-w-0 items-start gap-1.5 text-sm">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-court" aria-hidden="true" />
                    <span className="[overflow-wrap:anywhere]">
                      {venue.address}
                      {venue.address && venue.area ? ", " : ""}
                      <span className="font-semibold">{venue.area}</span>
                    </span>
                  </p>
                  <p className="mt-auto flex flex-wrap justify-between gap-2 pt-3 text-sm text-ink-muted">
                    <span>{venue.courts.length > 0 ? `${venue.courts.length} sân con` : "Chưa ghi số sân"}</span>
                    {/* "Tham khảo": the venue's own price, not what a match charges. */}
                    {price && (
                      <span>
                        Giá tham khảo <span className="font-semibold text-ink">{price}</span>
                      </span>
                    )}
                  </p>
                </article>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="border border-border bg-card p-5">
          <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">
            {area ? `Chưa có sân nào ở ${area}` : "Chưa có sân nào được đăng"}
          </p>
          {area && (
            <p className="mt-3">
              <TextLink href="/venues">Xem tất cả sân</TextLink>
            </p>
          )}
        </div>
      )}
      {(page.nextCursor || cursor) && (
        <nav aria-label="Trang" className="flex flex-wrap gap-x-6 gap-y-2">
          {cursor && <TextLink href={href({ area })}>Về đầu danh sách</TextLink>}
          {page.nextCursor && <TextLink href={href({ area, cursor: page.nextCursor })}>Xem thêm sân</TextLink>}
        </nav>
      )}
    </div>
  );
}

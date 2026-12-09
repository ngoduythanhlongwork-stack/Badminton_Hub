import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { matchesHref } from "@/lib/matches/filters";
import { getVenue } from "@/lib/venues/data";
import { venuePrice } from "@/lib/venues/labels";

type Params = Promise<{ venueId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const venue = await getVenue((await params).venueId);
  return {
    title: venue ? `${venue.name} · Badminton Hub` : "Không tìm thấy sân · Badminton Hub",
  };
}

function formatDate(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).format(new Date(value));
}

/*
 * A venue (plan F5): where it is, when it opens, what it has. The address is text (no map provider
 * yet). The API cannot list matches by venue, so the way on is the venue's area on /matches.
 * The price is guidance with its date: the venue sets the real price, Badminton Hub does not.
 */
export default async function VenuePage({ params }: { params: Params }) {
  const venue = await getVenue((await params).venueId);
  if (!venue) notFound();
  const price = venuePrice(venue.price);
  const rows: { term: string; value: ReactNode }[] = [
    {
      term: "Địa chỉ",
      value: [venue.address, venue.area].filter(Boolean).join(", ") || "Chưa có địa chỉ",
    },
    {
      term: "Giờ mở cửa",
      value: venue.openingHours.length > 0 ? venue.openingHours.join(" · ") : "Chưa cập nhật",
    },
    {
      term: "Sân con",
      value: venue.courts.length > 0 ? venue.courts.join(", ") : "Chưa cập nhật",
    },
    ...(venue.amenities.length > 0 ? [{ term: "Tiện ích", value: venue.amenities.join(", ") }] : []),
    {
      term: "Giá tham khảo",
      value:
        price && venue.price ? (
          <>
            <span className="font-semibold">{price}</span>
            <span className="block text-sm text-ink-muted">
              Cập nhật {formatDate(venue.price.updatedAt, venue.timeZone)}. Giá thật do sân quyết định.
            </span>
          </>
        ) : (
          "Chưa có"
        ),
    },
  ];

  return (
    <div className="max-w-[48rem] space-y-6">
      <Link
        href="/venues"
        className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-court underline-offset-4 hover:text-court-deep hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Tất cả sân
      </Link>
      <h1 className="font-display text-[2.25rem] leading-[1.05] font-bold text-balance [overflow-wrap:anywhere] text-ink sm:text-[2.75rem]">
        {venue.name}
      </h1>
      <dl className="border border-border bg-card">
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
      {venue.area && (
        <Link
          href={matchesHref({}, { area: venue.area })}
          // A long area name wraps instead of pushing the page sideways at 360px.
          className={cn(
            buttonVariants({ variant: "court" }),
            "h-auto min-h-11 max-w-full py-2.5 whitespace-normal [overflow-wrap:anywhere]",
          )}
        >
          Xem kèo ở {venue.area}
          <ArrowRight aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

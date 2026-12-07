import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/app/page-title";
import { DraftForm, EMPTY_DRAFT } from "@/components/host/match-form";
import { VenuePicker } from "@/components/host/venue-picker";
import { wallClock } from "@/lib/matches/authoring";
import { mayPublish, venuesInArea } from "@/lib/matches/hosting";
import { getVenueAreas } from "@/lib/players/current";
import { getVenue } from "@/lib/venues/data";

export const metadata: Metadata = { title: "Tạo kèo · Badminton Hub" };

type SearchParams = Promise<{ area?: string | string[]; venue?: string | string[] }>;

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

/*
 * "Tạo kèo" (plan F7): the venue first, then the match's details, saved as a draft. Only approved
 * organizers (matches.publish.own) draw up matches; everyone else is sent to the application, which
 * says where they stand. proxy.ts sends guests to log in first.
 */
export default async function NewMatchPage({ searchParams }: { searchParams: SearchParams }) {
  if (!(await mayPublish())) redirect("/profile/organizer");
  const params = await searchParams;
  const area = one(params.area);
  const venue = one(params.venue) ? await getVenue(one(params.venue)) : null;

  return (
    <div className="max-w-[56rem] space-y-6">
      <PageTitle>Tạo kèo</PageTitle>
      {venue ? (
        <DraftForm
          venue={{ id: venue.id, name: venue.name, address: venue.address, area: venue.area, timeZone: venue.timeZone, courts: venue.courts }}
          values={EMPTY_DRAFT}
          changeVenueHref={`/matches/new?area=${encodeURIComponent(venue.area)}`}
          today={wallClock(new Date(), venue.timeZone).date}
        />
      ) : (
        <VenuePicker
          action="/matches/new"
          area={area}
          areas={await getVenueAreas()}
          venues={area ? await venuesInArea(area) : null}
          hrefFor={(venueId) => `/matches/new?venue=${venueId}`}
        />
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageTitle } from "@/components/app/page-title";
import { TextLink } from "@/components/form/text-link";
import { DraftForm, PublishedForm, type DraftValues } from "@/components/host/match-form";
import { VenuePicker } from "@/components/host/venue-picker";
import { decisionsOpen, wallClock } from "@/lib/matches/authoring";
import { getOwnMatch, venuesInArea } from "@/lib/matches/hosting";
import type { Match } from "@/lib/matches/labels";
import { getVenueAreas } from "@/lib/players/current";
import { getVenue } from "@/lib/venues/data";

export const metadata: Metadata = { title: "Sửa kèo · Badminton Hub" };

type Params = Promise<{ matchId: string }>;
type SearchParams = Promise<{ area?: string | string[]; venue?: string | string[] }>;

function one(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

function draftValues(match: Match): DraftValues {
  const start = wallClock(match.startAt, match.venue.timeZone);
  return {
    title: match.title,
    description: match.description,
    format: match.format,
    style: match.style,
    court: match.venue.court,
    date: start.date,
    startTime: start.time,
    endTime: wallClock(match.endAt, match.venue.timeZone).time,
    minLevel: String(match.minLevel),
    maxLevel: String(match.maxLevel),
    capacity: String(match.capacity),
    joinMode: match.joinMode,
    hostPlays: match.hostPlays,
    rules: match.rules,
    courtAttested: match.courtAttestation.attested,
    fee: String(match.feeMinor),
    deposit: String(match.depositMinor),
    // Only the Host gets these back from the API (F8), which is who edits a draft.
    paymentRecipient: match.paymentInstruction?.recipient ?? "",
    paymentInstructions: match.paymentInstruction?.instructions ?? "",
  };
}

/*
 * Editing a match the signed-in account hosts (plan F7). A draft takes every field again (and may
 * move venue); a published match, before it starts, only its description and capacity. Anything
 * else has nothing to edit and goes back to its management page. Not the Host: not found.
 */
export default async function EditMatchPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { matchId } = await params;
  const match = await getOwnMatch(matchId);
  if (!match) notFound();
  const manage = `/matches/${match.id}/manage`;

  if (match.status !== "DRAFT") {
    if (!decisionsOpen(match, new Date())) redirect(manage);
    return (
      <div className="max-w-[56rem] space-y-6">
        <PageTitle>Sửa kèo</PageTitle>
        <p className="text-[0.9375rem] font-semibold [overflow-wrap:anywhere] text-ink">{match.title}</p>
        <PublishedForm matchId={match.id} description={match.description} capacity={match.capacity} occupied={match.occupied} />
        <p>
          <TextLink href={manage}>Quay lại quản lý kèo</TextLink>
        </p>
      </div>
    );
  }

  const query = await searchParams;
  const area = one(query.area);
  const chosen = one(query.venue);
  const venue = area ? null : await getVenue(chosen || match.venue.id);

  return (
    <div className="max-w-[56rem] space-y-6">
      <PageTitle>Sửa nháp</PageTitle>
      {venue ? (
        <DraftForm
          key={venue.id}
          venue={{
            id: venue.id,
            name: venue.name,
            address: venue.address,
            area: venue.area,
            timeZone: venue.timeZone,
            courts: venue.courts,
          }}
          // A new venue keeps everything but its court and the Host's word that it is booked: both belong to the venue.
          values={venue.id === match.venue.id ? draftValues(match) : { ...draftValues(match), court: "", courtAttested: false }}
          matchId={match.id}
          changeVenueHref={`/matches/${match.id}/edit?area=${encodeURIComponent(venue.area)}`}
          today={wallClock(new Date(), venue.timeZone).date}
        />
      ) : (
        <VenuePicker
          action={`/matches/${match.id}/edit`}
          area={area || match.venue.area}
          areas={await getVenueAreas()}
          venues={await venuesInArea(area || match.venue.area)}
          hrefFor={(venueId) => `/matches/${match.id}/edit?venue=${venueId}`}
        />
      )}
      <p>
        <TextLink href={manage}>Quay lại nháp</TextLink>
      </p>
    </div>
  );
}

import "server-only";
import { cache } from "react";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { isUuid } from "@/lib/ids";

/* Published venues (plan F5): public reads, without the session's token. */

export type Venue = components["schemas"]["Venue"];
export type VenuePage = components["schemas"]["VenuePage"];

export async function searchVenues(area: string | undefined, cursor?: string): Promise<VenuePage> {
  const query = { limit: 20, ...(area ? { area } : {}), ...(cursor ? { cursor } : {}) };
  return unwrap(await (await api({ anonymous: true })).GET("/api/v1/venues", { params: { query } }));
}

/** A published venue, or null for a malformed or unknown id. */
export const getVenue = cache(async (venueId: string): Promise<Venue | null> => {
  if (!isUuid(venueId)) return null;
  try {
    const venue = unwrap(
      await (await api({ anonymous: true })).GET("/api/v1/venues/{venueID}", { params: { path: { venueID: venueId } } }),
    );
    return venue.status === "PUBLISHED" ? venue : null;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

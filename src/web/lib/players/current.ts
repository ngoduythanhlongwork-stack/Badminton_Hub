import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";
import { isUuid } from "@/lib/ids";
import { knownBadges, type Badge } from "./badges";
import type { OwnerProfile } from "./profile";

/*
 * Reads for the signed-in player, deduplicated per request with React cache(): the app frame and
 * the page under it both ask, and the API is called once.
 */

export type Me = components["schemas"]["Me"];

/** null for a guest. Throws ApiError when the API answers with an error. */
export const getMe = cache(async (): Promise<Me | null> => {
  if (!isLiveSession(await getSession())) return null;
  return unwrap(await (await api()).GET("/api/v1/me"));
});

/** null for a guest. An account that never started onboarding gets NOT_STARTED, not 404. */
export const getOwnProfile = cache(async (): Promise<OwnerProfile | null> => {
  if (!isLiveSession(await getSession())) return null;
  return unwrap(await (await api()).GET("/api/v1/me/onboarding"));
});

/**
 * Area names of published venues, for the "Khu vực" suggestions. Recommendations match the player's
 * area to the venue's area by name (case-insensitive), so picking one of these is what makes the
 * "cùng khu vực" reason fire. Suggestions are a convenience: if the list fails, the field still works.
 */
export const getVenueAreas = cache(async (): Promise<string[]> => {
  try {
    const client = await api({ anonymous: true });
    const byKey = new Map<string, string>();
    // Every published venue, a page at a time; ten pages (1,000 venues) is far past the pilot.
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = unwrap(await client.GET("/api/v1/venues", { params: { query: { limit: 100, ...(cursor ? { cursor } : {}) } } }));
      for (const venue of result.items) {
        const area = venue.area.trim();
        if (area && !byKey.has(area.toLocaleLowerCase("vi"))) byKey.set(area.toLocaleLowerCase("vi"), area);
      }
      cursor = result.nextCursor || undefined;
      if (!cursor) break;
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
  } catch (error) {
    unstable_rethrow(error);
    console.warn("Could not load venue areas for suggestions", error);
    return [];
  }
});

export type PublicPlayer = components["schemas"]["PublicPlayer"];

/**
 * A player's public profile, or null when there is none to show: a malformed id (the API answers
 * 400 validation_failed, plan Global Constraints), an unknown account, or a profile not yet complete.
 * Asked without the session's token: the profile is public (D-09) and an expired token must not hide it.
 */
export const getPublicPlayer = cache(async (playerId: string): Promise<PublicPlayer | null> => {
  if (!isUuid(playerId)) return null;
  try {
    return unwrap(await (await api({ anonymous: true })).GET("/api/v1/players/{playerID}", { params: { path: { playerID: playerId } } }));
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

/**
 * The signed-in player's four badges (D-26), earned or not. null when they cannot be read: the
 * profile still opens, and says so, rather than failing on a decoration.
 */
export const getMyBadges = cache(async (): Promise<Badge[] | null> => {
  if (!isLiveSession(await getSession())) return null;
  try {
    return knownBadges(unwrap(await (await api()).GET("/api/v1/me/badges")).items);
  } catch (error) {
    unstable_rethrow(error);
    console.warn("Could not load the player's badges", error);
    return null;
  }
});

/** Another player's earned badges, empty unless they chose to show them (D-26); empty too when unreadable. */
export const getPublicBadges = cache(async (playerId: string): Promise<Badge[]> => {
  if (!isUuid(playerId)) return [];
  try {
    const result = unwrap(
      await (await api({ anonymous: true })).GET("/api/v1/players/{playerID}/badges", { params: { path: { playerID: playerId } } }),
    );
    return knownBadges(result.items).filter((badge) => badge.earned);
  } catch (error) {
    unstable_rethrow(error);
    console.warn("Could not load a player's badges", error);
    return [];
  }
});

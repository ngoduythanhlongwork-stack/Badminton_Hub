import "server-only";
import { cache } from "react";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import { isUuid } from "@/lib/ids";
import { getMe } from "@/lib/players/current";
import type { Venue } from "@/lib/venues/data";
import { canPublish, type OrganizerApplication, type Participant } from "./authoring";
import type { Match } from "./labels";

/*
 * Server reads for the Host's screens (plan F7), always with the session: a draft is visible only to
 * its Host, and only the Host may list a match's participants.
 */

/** Whether the signed-in account may draw up and publish matches (matches.publish.own); false for a guest. */
export const mayPublish = cache(async (): Promise<boolean> => {
  const me = await getMe();
  return me ? canPublish(me.permissions) : false;
});

/**
 * The match if the signed-in account is its Host, drafts included; null otherwise (a guest, another
 * account, a malformed or unknown id), so the page answers "not found" and says nothing about whose it is.
 */
export const getOwnMatch = cache(async (matchId: string): Promise<Match | null> => {
  if (!isUuid(matchId)) return null;
  const me = await getMe();
  if (!me) return null;
  try {
    const match = unwrap(await (await api()).GET("/api/v1/matches/{matchID}", { params: { path: { matchID: matchId } } }));
    return match.hostId === me.account.id ? match : null;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

/** Everyone who ever asked to join, in the order they came (the API's order). */
export async function getParticipants(matchId: string): Promise<Participant[]> {
  const page = unwrap(await (await api()).GET("/api/v1/matches/{matchID}/participants", { params: { path: { matchID: matchId } } }));
  return page.items;
}

/** The account's latest organizer application, or null if it never applied. */
export async function getMyApplication(): Promise<OrganizerApplication | null> {
  try {
    return unwrap(await (await api()).GET("/api/v1/me/organizer-application"));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** The published venues of one area (the API matches the area's name exactly), by name. */
export async function venuesInArea(area: string): Promise<Venue[]> {
  const page = unwrap(await (await api({ anonymous: true })).GET("/api/v1/venues", { params: { query: { area, limit: 100 } } }));
  return [...page.items].sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
}

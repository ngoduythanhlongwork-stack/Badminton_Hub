import "server-only";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { isUuid } from "@/lib/ids";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";
import type { Participation } from "./join-state";

/* Server reads for joining and "Hoạt động" (plan F6), always as the signed-in player. */

/** The player's latest participation in a match, any status; null for a guest or when they never joined. */
export async function getMyParticipation(matchId: string): Promise<Participation | null> {
  if (!isUuid(matchId) || !isLiveSession(await getSession())) return null;
  try {
    return unwrap(await (await api()).GET("/api/v1/matches/{matchID}/participation", { params: { path: { matchID: matchId } } }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export type ActivityItem = components["schemas"]["ActivityItem"];
export type ActivityView = "upcoming" | "history" | "hosted";
export const ACTIVITY_VIEWS: readonly ActivityView[] = ["upcoming", "history", "hosted"];

/** One list; 50 is weeks of play for the pilot, and the API has no cursor here. */
export const ACTIVITY_LIMIT = 50;

export async function getActivity(view: ActivityView): Promise<ActivityItem[]> {
  return unwrap(await (await api()).GET("/api/v1/me/activity", { params: { query: { view, limit: ACTIVITY_LIMIT } } })).items;
}

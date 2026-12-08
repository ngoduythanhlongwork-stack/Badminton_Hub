import "server-only";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { isUuid } from "@/lib/ids";
import { getPublicPlayer } from "@/lib/players/current";
import type { MessagePage } from "./room";

/* Server reads for playing and trust (plan F9), always as the signed-in account. */

export type RoomRead = { kind: "ok"; page: MessagePage } | { kind: "closed" } | { kind: "missing" };

/**
 * One page of a match room: the newest messages, or older ones from a cursor. "closed" when the
 * account may not read it (not in the match, or its reading window is over), "missing" for no match.
 */
export async function getRoomPage(matchId: string, cursor?: string): Promise<RoomRead> {
  if (!isUuid(matchId)) return { kind: "missing" };
  try {
    const page = unwrap(
      await (
        await api()
      ).GET("/api/v1/matches/{matchID}/room/messages", {
        params: { path: { matchID: matchId }, query: { limit: 50, ...(cursor && { cursor }) } },
      }),
    );
    return { kind: "ok", page };
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return { kind: "closed" };
    if (error instanceof ApiError && error.status === 404) return { kind: "missing" };
    throw error;
  }
}

/** Display names for the accounts in a room, read once each; an unreadable one is left out and shown as "Người chơi". */
export async function namesOf(ids: readonly string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids)];
  const found = await Promise.all(unique.map((id) => getPublicPlayer(id).catch(() => null)));
  return Object.fromEntries(found.flatMap((player, index) => (player ? [[unique[index], player.displayName] as const] : [])));
}

/** Whether the signed-in account currently blocks this one (the profile's "Chặn" / "Bỏ chặn"). */
export async function blocks(accountId: string): Promise<boolean> {
  const list = unwrap(await (await api()).GET("/api/v1/me/blocks"));
  return list.items.some((block) => block.accountId === accountId);
}

export type ReviewEligibility = components["schemas"]["ReviewEligibility"];

/** What the signed-in account may review in a match; null for no such match. */
export async function getReviewEligibility(matchId: string): Promise<ReviewEligibility | null> {
  if (!isUuid(matchId)) return null;
  try {
    return unwrap(await (await api()).GET("/api/v1/matches/{matchID}/reviews/mine", { params: { path: { matchID: matchId } } }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

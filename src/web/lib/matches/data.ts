import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { isUuid } from "@/lib/ids";
import { toApiQuery, type MatchFilters } from "./filters";
import type { Match } from "./labels";

/*
 * Server reads for discovery (plan F5). Matches and venues are public, so searches go without the
 * session's token; the visitor's X-Forwarded-For still reaches the API (rate limits, ADR-019).
 */

/** One page of the list. 12 fills two phone screens and keeps each "load more" quick on 4G. */
export const PAGE_SIZE = 12;

export type MatchPage = components["schemas"]["MatchPage"];

export async function searchMatches(filters: MatchFilters, cursor?: string): Promise<MatchPage> {
  const query = {
    ...toApiQuery(filters),
    limit: PAGE_SIZE,
    ...(cursor ? { cursor } : {}),
  };
  return unwrap(await (await api({ anonymous: true })).GET("/api/v1/matches", { params: { query } }));
}

/**
 * Any published match (every status but DRAFT), or null: a malformed id (400), an unknown one (404),
 * or a draft. Asked with the session when there is one: the API allows guests and retries as one.
 */
export const getMatch = cache(async (matchId: string): Promise<Match | null> => {
  if (!isUuid(matchId)) return null;
  try {
    const match = unwrap(
      await (
        await api()
      ).GET("/api/v1/matches/{matchID}", {
        params: { path: { matchID: matchId } },
      }),
    );
    return match.status === "DRAFT" ? null : match;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

export type Recommendation = { match: Match; reasons: string[] };

/** How many recommendations head the list: one featured and two compact (shape, F5). */
const RECOMMENDED = 3;

/**
 * The top recommendations for the signed-in player, with the match each one points to. A nudge, not
 * the page: when the API cannot answer, the list still shows and this returns nothing.
 */
export async function getRecommendations(): Promise<Recommendation[]> {
  try {
    const client = await api();
    const result = unwrap(await client.GET("/api/v1/recommendations/matches"));
    const top = result.items.slice(0, RECOMMENDED);
    const matches = await Promise.all(top.map((item) => getMatch(item.matchId)));
    return top.flatMap((item, index) => {
      const match = matches[index];
      // A match can fill or be cancelled between the two reads; only open ones are worth suggesting.
      return match && match.status === "OPEN" ? [{ match, reasons: item.reasons }] : [];
    });
  } catch (error) {
    unstable_rethrow(error);
    console.warn("Could not load recommendations", error);
    return [];
  }
}

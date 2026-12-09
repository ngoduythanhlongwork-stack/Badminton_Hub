import "server-only";
import { cookies } from "next/headers";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { serverEnv } from "@/lib/env";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";
import { SEARCH_COOKIE, SEARCH_IDLE_SECONDS, searchSessionFor, type AnalyticsEvent } from "./events";

/**
 * Records one funnel event for the signed-in player (POST /analytics/events) and says whether the API
 * took it. Measurement must never cost the player anything: a guest is skipped, and a failure is
 * logged, never thrown. Writes the search-session cookie, so call it only from a route handler or a
 * Server Action that re-renders anyway (a cookie written by a Server Action re-renders the page).
 */
export async function track(event: AnalyticsEvent): Promise<boolean> {
  try {
    if (!isLiveSession(await getSession())) return false;
    const store = await cookies();
    const session = searchSessionFor(event.eventType, store.get(SEARCH_COOKIE)?.value, () => crypto.randomUUID());
    if (session.keep) {
      store.set(SEARCH_COOKIE, session.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: serverEnv().production,
        path: "/",
        maxAge: SEARCH_IDLE_SECONDS,
      });
    }
    unwrap(
      await (
        await api()
      ).POST("/api/v1/analytics/events", {
        body: {
          eventType: event.eventType,
          clientEventId: event.clientEventId,
          searchSessionId: session.id,
          ...(event.matchId && { matchId: event.matchId }),
        },
      }),
    );
    return true;
  } catch (error) {
    console.warn("Analytics event not recorded", event.eventType, error);
    return false;
  }
}

import type { components } from "@/lib/api/schema";
import { isUuid } from "@/lib/ids";

/*
 * Funnel analytics (plan F11, GL-07). The API takes three interaction events from a client; every
 * outcome (JoinConfirmed, ReviewSubmitted, attendance…) it records itself from what really happened,
 * so the web never reports a success. Event names come from openapi.json, not from here.
 */

export type AnalyticsEventType = components["schemas"]["AnalyticsEventRequest"]["eventType"];

export type AnalyticsEvent = {
  eventType: AnalyticsEventType;
  /** Required for every event but SearchSubmitted. */
  matchId?: string;
  /** The API keeps one event per id, so a retry of the same view or join is counted once. */
  clientEventId: string;
};

/** The views the browser reports (/api/bff/analytics). JoinStarted comes from the join action, keyed by its Idempotency-Key. */
export const VIEW_EVENTS = ["SearchSubmitted", "MatchDetailViewed"] as const satisfies readonly AnalyticsEventType[];
export type ViewEventType = (typeof VIEW_EVENTS)[number];

/** The search session id: an httpOnly cookie of its own, so the iron-session seal is never rewritten for analytics. */
export const SEARCH_COOKIE = "bh_search";
/** D-24: a search session ends after 30 minutes without activity. */
export const SEARCH_IDLE_SECONDS = 30 * 60;

const CLIENT_EVENT_ID_MAX = 128;

/**
 * Which search session an event belongs to. A search (a look at the match list) continues the current
 * session or starts one; a detail view or a join continues it. Without a session, a detail view (a link
 * opened cold) gets a one-off id and starts nothing, so it never counts as search -> detail. `keep`
 * says whether to (re)write the cookie: every activity inside a session keeps it alive.
 */
export function searchSessionFor(
  eventType: AnalyticsEventType,
  current: string | undefined,
  newId: () => string,
): { id: string; keep: boolean } {
  const session = current && isUuid(current) ? current : undefined;
  if (session) return { id: session, keep: true };
  return { id: newId(), keep: eventType === "SearchSubmitted" };
}

/** A view the browser sent, or null when it is not one the browser may report. */
export function parseViewEvent(body: unknown): AnalyticsEvent | null {
  if (!body || typeof body !== "object") return null;
  const { eventType, matchId, clientEventId } = body as Record<string, unknown>;
  if (!VIEW_EVENTS.includes(eventType as ViewEventType)) return null;
  if (typeof clientEventId !== "string" || clientEventId.length === 0 || clientEventId.length > CLIENT_EVENT_ID_MAX) return null;
  if (eventType === "SearchSubmitted") return { eventType, clientEventId };
  if (typeof matchId !== "string" || !isUuid(matchId)) return null;
  return { eventType: eventType as ViewEventType, matchId, clientEventId };
}

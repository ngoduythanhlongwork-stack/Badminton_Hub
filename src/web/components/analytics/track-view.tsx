"use client";

import { useEffect, useRef } from "react";
import type { ViewEventType } from "@/lib/analytics/events";

/** A fresh id per view; crypto.randomUUID needs a secure context, which a LAN address in development is not. */
function eventId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Reports one view to /api/bff/analytics once the page is on screen, and renders nothing. Mount it only
 * for a signed-in player (the API needs an actor), and give it a React `key` that changes with what was
 * viewed (the filters, the match) so a new search is a new view while a re-render is not.
 */
export function TrackView({ eventType, matchId }: { eventType: ViewEventType; matchId?: string }) {
  const sent = useRef(false);
  useEffect(() => {
    // Development runs effects twice; the ref survives that, so a view is reported once.
    if (sent.current) return;
    sent.current = true;
    void fetch("/api/bff/analytics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventType, matchId, clientEventId: eventId() }),
      // The player may tap a match before this lands; keepalive lets it finish after navigation.
      keepalive: true,
    }).catch(() => {});
  }, [eventType, matchId]);
  return null;
}

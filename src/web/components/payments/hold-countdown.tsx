"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { minutesLeft } from "@/lib/payments/payments";

/** About two minutes of re-reads: past the API's sweep, without polling forever on a tab left open. */
const MAX_TRIES = 12;

/**
 * "còn 12 phút" beside the server's deadline (plan F8). The deadline itself is rendered by the server
 * and never moved here; this only counts down to it. When it passes the page is read again, so what
 * the player sees next (released, or held longer after a report) is the API's answer, not a guess.
 * Rendered empty on the server: the minutes depend on the browser's clock.
 */
export function HoldCountdown({ expiresAt }: { expiresAt: string }) {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setLeft(minutesLeft(expiresAt, new Date()));
    tick();
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (left !== 0 || tries >= MAX_TRIES) return;
    // The API releases holds on a one-minute sweep: read again a few times, then stop and say so.
    const timer = window.setTimeout(() => {
      setTries((count) => count + 1);
      router.refresh();
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [left, tries, router]);

  if (left === null) return null;
  if (left > 0) return <span className="tabular-nums">{` (còn ${left} phút)`}</span>;
  return <span>{tries < MAX_TRIES ? " (đã hết giờ, đang tải lại)" : " (đã hết giờ, tải lại trang để xem chỗ còn không)"}</span>;
}

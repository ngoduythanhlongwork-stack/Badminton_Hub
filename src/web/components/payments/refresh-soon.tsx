"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Reads the page again every few seconds, a bounded number of times: for what the API writes a moment
 * after the request that caused it (a new participation's amounts, plan F8). Renders nothing.
 */
export function RefreshSoon({ every = 2_000, times = 15 }: { every?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let left = times;
    const timer = window.setInterval(() => {
      left -= 1;
      if (left < 0) window.clearInterval(timer);
      else router.refresh();
    }, every);
    return () => window.clearInterval(timer);
  }, [every, times, router]);
  return null;
}

"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { formatMatchDay } from "@/lib/format/datetime";
import type { Match } from "@/lib/matches/labels";
import { MatchCard } from "./match-card";

type Page = { items: Match[]; nextCursor: string };

class PageError extends Error {}

async function fetchPage(search: string, cursor: string): Promise<Page> {
  const params = new URLSearchParams(search);
  params.set("cursor", cursor);
  const response = await fetch(`/api/bff/matches?${params}`, {
    headers: { accept: "application/json" },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new PageError(body?.error?.message ?? "Chưa tải được thêm kèo. Thử lại sau vài giây.");
  return body as Page;
}

/** Day groups in start order: the list is sorted by start time, so equal days are neighbours. */
function byDay(matches: Match[], now: Date) {
  const groups: { day: string; matches: Match[] }[] = [];
  for (const match of matches) {
    const day = formatMatchDay(match.startAt, match.venue.timeZone, now);
    const last = groups.at(-1);
    if (last?.day === day) last.matches.push(match);
    else groups.push({ day, matches: [match] });
  }
  return groups;
}

/*
 * The match list (plan F5). The first page comes from the server with the page; later pages load
 * through the BFF when the end of the list nears, with a "Xem thêm kèo" button for keyboards and
 * slow phones. A match can appear on two pages only if the API's cursor were wrong, so ids are
 * deduplicated anyway rather than shown twice.
 */
export function MatchList({ initial, search, now }: { initial: Page; search: string; now: string }) {
  const today = new Date(now);
  const sentinel = useRef<HTMLDivElement>(null);
  const idPrefix = useId();
  const query = useInfiniteQuery({
    queryKey: ["matches", search],
    queryFn: ({ pageParam }) => fetchPage(search, pageParam),
    initialPageParam: "",
    initialData: { pages: [initial], pageParams: [""] },
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const { hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError, error } = query;

  useEffect(() => {
    const target = sentinel.current;
    if (!target || !hasNextPage || isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  const seen = new Set<string>();
  const matches = query.data.pages.flatMap((page) => page.items).filter((match) => !seen.has(match.id) && seen.add(match.id));
  const loadedPages = query.data.pages.length;

  return (
    <div>
      {byDay(matches, today).map((group, index) => (
        <section key={group.day} aria-labelledby={`${idPrefix}-day-${index}`} className="mt-6 first:mt-0">
          <h3 id={`${idPrefix}-day-${index}`} className="font-display text-[1.375rem] leading-none font-bold text-ink">
            {group.day}
          </h3>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {group.matches.map((match) => (
              <li key={match.id} className="flex min-w-0">
                <MatchCard match={match} now={today} as="h4" />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div ref={sentinel} />
      {/* Polite: a screen reader hears that more arrived without losing its place. */}
      <p className="sr-only" aria-live="polite">
        {loadedPages > 1 ? `Đã hiện ${matches.length} kèo.` : ""}
      </p>
      {isFetchNextPageError && (
        <p role="alert" className="mt-6 text-[0.9375rem] font-medium text-destructive">
          {error instanceof PageError ? error.message : "Chưa tải được thêm kèo. Thử lại sau vài giây."}
        </p>
      )}
      {hasNextPage ? (
        <Button
          type="button"
          variant="outline"
          className="mt-6 w-full sm:w-auto"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {isFetchingNextPage ? "Đang tải thêm kèo…" : isFetchNextPageError ? "Thử tải lại" : "Xem thêm kèo"}
        </Button>
      ) : (
        loadedPages > 1 && (
          <p className="mt-6 text-[0.9375rem] text-ink-muted">{search ? "Đã hết kèo khớp bộ lọc này." : "Đã hết kèo sắp diễn ra."}</p>
        )
      )}
    </div>
  );
}

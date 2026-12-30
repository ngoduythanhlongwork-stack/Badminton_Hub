import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/app/page-title";
import { TextLink } from "@/components/form/text-link";
import { MascotPanel } from "@/components/app/mascot-panel";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { getMatch } from "@/lib/matches/data";
import type { Match } from "@/lib/matches/labels";
import { internalPath } from "@/lib/navigation";
import { listNotifications, type Notification } from "@/lib/notifications/data";
import { cn } from "@/lib/utils";
import { openNotification } from "./actions";

export const metadata: Metadata = { title: "Thông báo · Badminton Hub" };

type SearchParams = Promise<{ cursor?: string | string[] }>;

/** Notifications have no venue; the pilot runs in Ho Chi Minh City (PRODUCT.md), so times are Vietnam's. */
const TIME_ZONE = "Asia/Ho_Chi_Minh";
const CLOCK = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE });

function when(createdAt: string, now: Date): string {
  return `${formatMatchDay(createdAt, TIME_ZONE, now)} · ${CLOCK.format(new Date(createdAt))}`;
}

/*
 * "Thông báo" (plan F6): due in-app notifications, newest first. Opening one marks it read and goes
 * to its actionPath (a Server Action, so the read is recorded before the page changes); one already
 * read is a plain link. The header bell counts what is unread here. proxy.ts sends guests to log in.
 */
export default async function NotificationsPage({ searchParams }: { searchParams: SearchParams }) {
  const { cursor: rawCursor } = await searchParams;
  const cursor = typeof rawCursor === "string" ? rawCursor.slice(0, 512) : undefined;
  const page = await listNotifications(cursor);
  const now = new Date();
  const matches = await matchesFor(page.items);

  return (
    <div className="max-w-[48rem] space-y-6">
      <PageTitle>Thông báo</PageTitle>
      {page.items.length > 0 ? (
        <ul className="space-y-2">
          {page.items.map((item) => (
            <NotificationRow key={item.id} item={item} match={matches.get(matchIdOf(item) ?? "") ?? null} now={now} />
          ))}
        </ul>
      ) : (
        <MascotPanel pose={cursor ? null : "wave"} data-testid="notifications-empty">
          <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">
            {cursor ? "Không còn thông báo cũ hơn" : "Chưa có thông báo nào"}
          </p>
          <p className="mt-2 max-w-[36rem] text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Khi bạn tham gia một kèo, thông báo xác nhận và lời nhắc trước giờ chơi sẽ hiện ở đây.
          </p>
          <p className="mt-4">
            {cursor ? <TextLink href="/notifications">Về thông báo mới nhất</TextLink> : <TextLink href="/matches">Tìm kèo</TextLink>}
          </p>
        </MascotPanel>
      )}
      {(page.nextCursor || cursor) && page.items.length > 0 && (
        <p className="flex flex-wrap gap-x-6 gap-y-2">
          {cursor && <TextLink href="/notifications">Về thông báo mới nhất</TextLink>}
          {page.nextCursor && (
            <TextLink href={`/notifications?cursor=${encodeURIComponent(page.nextCursor)}`}>Xem thông báo cũ hơn</TextLink>
          )}
        </p>
      )}
    </div>
  );
}

const MATCH_PATH = /^\/matches\/([0-9a-f-]{36})(?:\/manage)?$/i;

function matchIdOf(item: Notification): string | null {
  return MATCH_PATH.exec(item.actionPath)?.[1] ?? null;
}

/**
 * The match each notification is about. The API's text is the same for every match ("Đã xác nhận
 * tham gia"), so the row names the match and its time (critique F4). A match that cannot be read
 * leaves the row as the API wrote it.
 */
async function matchesFor(items: Notification[]): Promise<Map<string, Match>> {
  const ids = [...new Set(items.flatMap((item) => matchIdOf(item) ?? []))];
  const found = await Promise.all(ids.map((id) => getMatch(id).catch(() => null)));
  return new Map(found.flatMap((match) => (match ? [[match.id, match] as const] : [])));
}

const ROW = "flex w-full gap-3 border bg-card p-4 text-left transition-colors sm:p-5";

function NotificationRow({ item, match, now }: { item: Notification; match: Match | null; now: Date }) {
  const unread = item.readAt === null;
  const content = (
    <>
      <span aria-hidden="true" className={cn("mt-1.5 size-2.5 shrink-0", unread ? "bg-court" : "border border-input bg-transparent")} />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span className={cn("text-[1.0625rem] leading-snug [overflow-wrap:anywhere] text-ink", unread ? "font-bold" : "font-semibold")}>
            {item.title}
          </span>
          <span className="text-sm whitespace-nowrap text-ink-muted tabular-nums">{when(item.createdAt, now)}</span>
        </span>
        {match && (
          <span className="block text-[0.9375rem] leading-snug font-semibold [overflow-wrap:anywhere] text-ink">
            {match.title}
            <span className="font-normal text-ink-muted tabular-nums">
              {" · "}
              {formatTimeRange(match.startAt, match.endAt, match.venue.timeZone)},{" "}
              {formatMatchDay(match.startAt, match.venue.timeZone, now)}
            </span>
          </span>
        )}
        <span
          className={cn(
            "block text-[0.9375rem] leading-relaxed text-pretty [overflow-wrap:anywhere]",
            unread ? "text-ink" : "text-ink-muted",
          )}
        >
          {item.body}
        </span>
        {unread && <span className="block text-sm font-semibold text-court">Chưa đọc</span>}
      </span>
    </>
  );
  return <li>{unread ? <UnreadForm item={item}>{content}</UnreadForm> : <ReadLink item={item}>{content}</ReadLink>}</li>;
}

function UnreadForm({ item, children }: { item: Notification; children: ReactNode }) {
  return (
    <form action={openNotification}>
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="actionPath" value={item.actionPath} />
      <button type="submit" className={cn(ROW, "cursor-pointer border-court hover:bg-court/6")}>
        {children}
      </button>
    </form>
  );
}

function ReadLink({ item, children }: { item: Notification; children: ReactNode }) {
  return (
    <Link href={internalPath(item.actionPath) ?? "/notifications"} className={cn(ROW, "border-border hover:border-ink-muted")}>
      {children}
    </Link>
  );
}

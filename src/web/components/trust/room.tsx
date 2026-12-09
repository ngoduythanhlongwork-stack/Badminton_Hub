"use client";

import { LoaderCircle, RotateCw, SendHorizontal, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { sendRoomMessage } from "@/app/(app)/trust/actions";
import { ReportToggle } from "@/components/trust/report-toggle";
import { Button } from "@/components/ui/button";
import { formatClock } from "@/lib/format/datetime";
import { byDay, checkMessage, MESSAGE_MAX, mergeMessages, messageLength, POLL_MS, type Message } from "@/lib/trust/room";
import { cn } from "@/lib/utils";

type Pending = { key: string; body: string; failed: string | null };
type PageBody = { items: Message[]; nextCursor: string; names: Record<string, string> };

/*
 * The match room (plan F9). The newest page comes from the server; while the tab is visible the
 * room reads it again every 5 seconds through the BFF, and stops while hidden. "Xem tin cũ hơn" reads
 * older pages from the cursor. A message being sent sits under the conversation as "Đang gửi…" and
 * joins it only with what the API returns; a failed one keeps its key, so "Gửi lại" cannot post it
 * twice.
 */
export function Room({
  matchId,
  initial,
  names: initialNames,
  viewerId,
  hostId,
  timeZone,
  now,
  writable,
}: {
  matchId: string;
  initial: { items: Message[]; nextCursor: string };
  names: Record<string, string>;
  viewerId: string;
  hostId: string;
  timeZone: string;
  /** The server's now, so both renders print the same day labels. */
  now: string;
  writable: boolean;
}) {
  const [messages, setMessages] = useState<Message[]>(initial.items);
  const [names, setNames] = useState(initialNames);
  const [older, setOlder] = useState(initial.nextCursor);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const [closed, setClosed] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [today, setToday] = useState(() => new Date(now));
  const top = useRef<HTMLParagraphElement>(null);

  const absorb = useCallback((page: PageBody) => {
    setMessages((current) => mergeMessages(current, page.items));
    setNames((current) => ({ ...current, ...page.names }));
  }, []);

  // Open on the newest message.
  useEffect(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight });
  }, []);

  useEffect(() => {
    if (closed) return;
    let timer: number | undefined;
    const read = async () => {
      try {
        const response = await fetch(`/api/bff/matches/${matchId}/room`, { cache: "no-store" });
        if (response.status === 403 || response.status === 404) {
          setClosed(true);
          return;
        }
        if (!response.ok) return;
        const nearBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
        absorb((await response.json()) as PageBody);
        setToday(new Date());
        if (nearBottom) requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight }));
      } catch {
        // A dropped poll is retried on the next tick.
      }
    };
    const start = () => {
      window.clearInterval(timer);
      if (document.visibilityState === "visible") timer = window.setInterval(read, POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void read();
      start();
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [matchId, closed, absorb]);

  async function showOlder() {
    setLoadingOlder(true);
    setOlderFailed(false);
    const before = document.documentElement.scrollHeight;
    try {
      const response = await fetch(`/api/bff/matches/${matchId}/room?cursor=${encodeURIComponent(older)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const page = (await response.json()) as PageBody;
      absorb(page);
      setOlder(page.nextCursor);
      // Keep the message the reader was looking at where it was.
      requestAnimationFrame(() => window.scrollBy({ top: document.documentElement.scrollHeight - before }));
      if (!page.nextCursor) requestAnimationFrame(() => top.current?.focus());
    } catch {
      setOlderFailed(true);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function deliver(next: Pending) {
    setPending({ ...next, failed: null });
    const result = await sendRoomMessage({ matchId, body: next.body, key: next.key });
    if (result.ok) {
      setMessages((current) => mergeMessages(current, [result.data]));
      setPending(null);
      requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight }));
    } else {
      setPending({ ...next, failed: result.message });
    }
  }

  const groups = byDay(messages, timeZone, today);
  return (
    // "group/room": while a report panel is open the composer stops sticking, so it never covers the panel's fields (WCAG 2.4.11).
    <div className="group/room space-y-4">
      {older ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={showOlder} disabled={loadingOlder} className="max-sm:w-full">
            {loadingOlder && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {loadingOlder ? "Đang tải…" : "Xem tin cũ hơn"}
          </Button>
          {olderFailed && <p className="text-sm font-medium text-destructive">Chưa tải được tin cũ. Thử lại.</p>}
        </div>
      ) : (
        messages.length > 0 && (
          <p ref={top} tabIndex={-1} className="text-sm text-ink-muted focus:outline-none">
            Đầu cuộc trò chuyện.
          </p>
        )
      )}

      <div role="log" aria-label="Tin nhắn" className="space-y-5">
        {messages.length === 0 && (
          <p className="border border-border bg-card p-4 text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Chưa có tin nào. Hỏi Host về sân, giờ đến hay cách chia cặp: mọi người trong kèo đều đọc được.
          </p>
        )}
        {groups.map((group) => (
          <section key={group.day} aria-label={group.day} className="space-y-2">
            <p className="flex items-center gap-3 text-sm font-semibold text-ink-muted" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              {group.day}
              <span className="h-px flex-1 bg-border" />
            </p>
            <ol className="space-y-2">
              {group.messages.map((message) => (
                <MessageItem
                  key={message.id}
                  message={message}
                  name={message.senderId === viewerId ? "Bạn" : (names[message.senderId] ?? "Người chơi")}
                  own={message.senderId === viewerId}
                  senderId={message.senderId}
                  host={message.senderId === hostId}
                  time={formatClock(message.createdAt, timeZone)}
                  day={group.day}
                />
              ))}
            </ol>
          </section>
        ))}
      </div>

      {pending && (
        <div className="space-y-2 border border-dashed border-ink-muted bg-card p-3" aria-live="polite">
          <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] text-ink">{pending.body}</p>
          {pending.failed ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                Chưa gửi được. {pending.failed}
              </p>
              <Button variant="outline" size="sm" onClick={() => deliver(pending)}>
                <RotateCw aria-hidden="true" />
                Gửi lại
              </Button>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-sm text-ink-muted">
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              Đang gửi…
            </p>
          )}
        </div>
      )}

      {closed ? (
        <p className="border-2 border-ink bg-card p-4 text-[0.9375rem] leading-relaxed text-ink">
          Bạn không còn đọc được phòng này. Tải lại trang để xem lý do.
        </p>
      ) : (
        writable && (
          <Composer
            busy={pending !== null && pending.failed === null}
            blocked={pending?.failed != null}
            onSend={(body) => deliver({ key: crypto.randomUUID(), body, failed: null })}
            onEditFailed={() => {
              const body = pending?.body ?? "";
              setPending(null);
              return body;
            }}
          />
        )
      )}
    </div>
  );
}

function MessageItem({
  message,
  name,
  own,
  senderId,
  host,
  time,
  day,
}: {
  message: Message;
  name: string;
  own: boolean;
  /** Others' names lead to their profile, where the reader can see their record or block them (critique F11). */
  senderId: string;
  host: boolean;
  time: string;
  day: string;
}) {
  return (
    <li
      className={cn(
        "space-y-1.5 border bg-card p-3",
        own ? "border-court" : "border-border",
        own && "ml-6 sm:ml-12",
        !own && "mr-6 sm:mr-12",
      )}
    >
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        {own ? (
          <span className="font-semibold [overflow-wrap:anywhere] text-ink">{name}</span>
        ) : (
          <Link
            href={`/players/${senderId}`}
            className="font-semibold [overflow-wrap:anywhere] text-ink underline decoration-border underline-offset-4 hover:decoration-ink"
          >
            {name}
          </Link>
        )}
        {host && <span className="border border-ink px-1.5 text-xs font-semibold text-ink">Host</span>}
        <span className="text-ink-muted tabular-nums">
          <span className="sr-only">{day}, </span>
          {time}
        </span>
      </p>
      <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] text-ink">{message.body}</p>
      {!own && (
        <ReportToggle
          quiet
          subjectType="MESSAGE"
          subjectId={message.id}
          targetActorId={message.senderId}
          heading={`Báo cáo tin nhắn của ${name}?`}
          who={`tin nhắn của ${name} lúc ${time}`}
        />
      )}
    </li>
  );
}

/** The box at the foot of the room: Ctrl+Enter or "Gửi" sends; the count shows only near the limit. */
function Composer({
  busy,
  blocked,
  onSend,
  onEditFailed,
}: {
  busy: boolean;
  /** A message failed: send it again or take it back into the box before writing another. */
  blocked: boolean;
  onSend: (body: string) => void;
  onEditFailed: () => string;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const length = messageLength(body);

  function submit() {
    const problem = checkMessage(body);
    setError(problem);
    if (problem) {
      field.current?.focus();
      return;
    }
    onSend(body);
    setBody("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!busy && !blocked) submit();
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      noValidate
      data-room-composer
      className="sticky bottom-0 group-has-[[data-report-panel]]/room:static [@media(max-height:32rem)]:static -mx-4 space-y-2 border-t-2 border-ink bg-floor px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:mx-0 sm:px-0"
    >
      <label htmlFor={id} className="block text-[0.9375rem] font-semibold text-ink">
        Tin nhắn
      </label>
      <textarea
        ref={field}
        id={id}
        rows={2}
        value={body}
        onChange={(event) => {
          setBody(event.target.value);
          if (error) setError(null);
        }}
        onKeyDown={onKeyDown}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-note`}
        className="block w-full min-w-0 resize-y rounded-md border border-input bg-card px-3.5 py-3 text-base leading-relaxed text-ink caret-court hover:border-ink-muted aria-invalid:border-2 aria-invalid:border-destructive"
      />
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <p id={`${id}-note`} className={cn("min-w-0 flex-1 text-sm", error ? "font-medium text-destructive" : "text-ink-muted")}>
          {error ??
            (blocked ? (
              "Tin trước chưa gửi được: gửi lại, hoặc sửa nó."
            ) : length > MESSAGE_MAX - 200 ? (
              `${length.toLocaleString("vi-VN")}/${MESSAGE_MAX.toLocaleString("vi-VN")} ký tự`
            ) : (
              <>
                Mọi người trong kèo đều đọc được.
                {/* A shortcut only a keyboard can use: not said on touch screens (critique F16). */}
                <span className="[@media(pointer:coarse)]:hidden"> Ctrl+Enter để gửi.</span>
              </>
            ))}
        </p>
        <div className="flex items-center gap-3">
          {blocked && (
            <Button
              type="button"
              variant="link"
              size="inline"
              className="min-h-11"
              onClick={() => {
                setBody(onEditFailed());
                field.current?.focus();
              }}
            >
              Sửa tin chưa gửi
            </Button>
          )}
          <Button type="submit" disabled={busy || blocked} className="min-w-28">
            <SendHorizontal aria-hidden="true" />
            Gửi
          </Button>
        </div>
      </div>
    </form>
  );
}

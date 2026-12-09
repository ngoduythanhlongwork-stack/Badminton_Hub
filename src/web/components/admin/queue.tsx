import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Filter } from "@/lib/admin/labels";
import { cn } from "@/lib/utils";

/*
 * The pieces every Admin queue shares (plan F10): a status filter made of links (the URL holds the
 * state, so a queue can be bookmarked and the back button works), a plain table, and cursor paging
 * that only goes forward, as the API does, with a way back to the first page.
 */

export const CHIP = "inline-flex min-h-11 items-center px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors";

function href(base: string, params: Record<string, string>): string {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== ""));
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

export function FilterNav<T extends string>({ base, filters, current }: { base: string; filters: Filter<T>[]; current: T | "" }) {
  // py-1.5: room for the 3px focus ring at 3px offset, which a scrolling row would clip.
  return (
    <nav
      aria-label="Lọc theo trạng thái"
      className="-mx-4 overflow-x-auto px-4 py-1.5 sm:-mx-8 sm:px-8 lg:mx-0 lg:overflow-visible lg:px-0"
    >
      <ul className="flex gap-1.5">
        {filters.map((filter) => {
          const active = filter.value === current;
          return (
            <li key={filter.value || "all"} className="shrink-0">
              <Link
                href={href(base, { status: filter.value || "all" })}
                aria-current={active ? "page" : undefined}
                className={cn(CHIP, active ? "bg-court text-court-ink" : "border border-input bg-card text-ink hover:border-ink-muted")}
              >
                {filter.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** "Xem tiếp" to the next page, "Về trang đầu" once past the first; both keep the filter. */
export function Pager({
  base,
  status,
  cursor,
  nextCursor,
}: {
  base: string;
  status: string;
  cursor: string | undefined;
  nextCursor: string;
}) {
  if (!cursor && !nextCursor) return null;
  return (
    <nav aria-label="Trang" className="flex flex-wrap items-center gap-x-6 gap-y-3">
      {nextCursor && (
        <Link
          href={href(base, { status, cursor: nextCursor })}
          className={cn(CHIP, "gap-2 border-2 border-ink bg-card text-ink hover:bg-floor")}
        >
          Xem tiếp
          <ArrowRight className="size-5" aria-hidden="true" />
        </Link>
      )}
      {cursor && (
        <Link
          href={href(base, { status })}
          className="min-h-11 content-center font-semibold text-court underline underline-offset-4 hover:text-court-deep"
        >
          Về trang đầu
        </Link>
      )}
    </nav>
  );
}

export type Head = string | { label: string; hidden: true };

/**
 * A queue's table: white on the floor, a 2px court rule under the header, ruled rows. Wide tables scroll
 * inside their own frame, which takes keyboard focus (named by the caption) so the arrows can scroll it.
 */
export function QueueTable({ caption, head, children }: { caption: string; head: Head[]; children: ReactNode }) {
  return (
    <div role="region" aria-label={caption} tabIndex={0} className="overflow-x-auto border border-border bg-card">
      <table className="w-full min-w-[40rem] border-collapse text-left text-[0.9375rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-court">
            {head.map((item) => {
              const label = typeof item === "string" ? item : item.label;
              return (
                <th key={label} scope="col" className="px-4 py-3 text-[0.875rem] font-semibold whitespace-nowrap text-ink-muted">
                  {typeof item === "string" ? label : <span className="sr-only">{label}</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-border [&>tr:last-child]:border-b-0 [&_td]:px-4 [&_td]:py-3 [&_td]:align-top">
          {children}
        </tbody>
      </table>
    </div>
  );
}

/** The empty queue: what is empty, and a way to see everything. */
export function EmptyQueue({ children, allHref }: { children: ReactNode; allHref?: string }) {
  return (
    <div className="space-y-2 border border-border bg-card p-5">
      <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">{children}</p>
      {allHref && (
        <Link href={allHref} className="font-semibold text-court underline underline-offset-4 hover:text-court-deep">
          Xem tất cả
        </Link>
      )}
    </div>
  );
}

/** A ruled list of facts on white: the term in a 10rem column from 640px. */
export function Facts({ items }: { items: { term: string; value: ReactNode; testId?: string }[] }) {
  return (
    <dl className="divide-y divide-border border border-border bg-card">
      {items.map((item) => (
        <div key={item.term} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
          <dt className="text-[0.875rem] font-semibold text-ink-muted">{item.term}</dt>
          <dd data-testid={item.testId} className="min-w-0 [overflow-wrap:anywhere] text-ink">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A section of an admin page: a Title-size h2 and its content. */
export function AdminSection({ id, title, children, className }: { id: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("space-y-4", className)}>
      <h2 id={id} className="font-display text-[1.875rem] leading-none font-bold text-balance text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

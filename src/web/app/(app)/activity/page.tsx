import { ArrowRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActivityStatus } from "@/components/activity/activity-status";
import { PageTitle } from "@/components/app/page-title";
import { TextLink } from "@/components/form/text-link";
import { OnboardingPrompt } from "@/components/players/onboarding-prompt";
import { buttonVariants } from "@/components/ui/button";
import { MascotPanel } from "@/components/app/mascot-panel";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { mayPublish } from "@/lib/matches/hosting";
import { ACTIVITY_VIEWS, getActivity, type ActivityItem, type ActivityView } from "@/lib/participations/data";
import { getOwnProfile } from "@/lib/players/current";
import { FORMATS, labelOf } from "@/lib/players/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Hoạt động · Badminton Hub" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const VIEWS: Record<ActivityView, { label: string; heading: string; href: string }> = {
  upcoming: { label: "Sắp tới", heading: "Kèo sắp tới", href: "/activity" },
  history: { label: "Lịch sử", heading: "Kèo đã qua hoặc đã hủy", href: "/activity?view=history" },
  hosted: { label: "Tôi tổ chức", heading: "Kèo bạn tổ chức", href: "/activity?view=hosted" },
};

const CHIP =
  "inline-flex min-h-11 w-full items-center justify-center px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors";

/*
 * "Hoạt động" (plan F6): the player's own matches, one list at a time. The tab is in the URL
 * (shape: three tabs as links), so it survives a reload and the back button; "Sắp tới" is the plain
 * /activity. Times are the venue's. proxy.ts sends guests to log in first.
 */
export default async function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  const { view: raw } = await searchParams;
  const view = (ACTIVITY_VIEWS as readonly unknown[]).includes(raw) ? (raw as ActivityView) : null;
  // One URL per tab: an unknown or repeated value, or the default spelled out, settles on the clean link.
  if (raw !== undefined && (view === null || view === "upcoming")) redirect("/activity");
  const current = view ?? "upcoming";
  const [items, profile, publish] = await Promise.all([getActivity(current), getOwnProfile(), mayPublish()]);
  const now = new Date();

  return (
    <div className="space-y-6">
      <PageTitle>Hoạt động</PageTitle>
      {/* Joining needs a finished profile: a new player learns that here, before "Tìm kèo" sends them to a button they cannot use. */}
      {profile && profile.status !== "COMPLETE" && <OnboardingPrompt profile={profile} next="/activity" />}
      <nav aria-label="Xem hoạt động">
        <ul className="grid grid-cols-3 gap-1.5 sm:flex sm:gap-2">
          {ACTIVITY_VIEWS.map((key) => (
            <li key={key} className="min-w-0 sm:shrink-0">
              <Link
                href={VIEWS[key].href}
                aria-current={key === current ? "page" : undefined}
                className={cn(
                  CHIP,
                  "max-sm:px-1 max-sm:text-[0.875rem]",
                  key === current ? "bg-court text-court-ink" : "border border-input bg-card text-ink hover:border-ink-muted",
                )}
              >
                {VIEWS[key].label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {/* Paid matches (F8): money owed, transfers to confirm and refunds each have a page; the header has no room for them. */}
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.9375rem] text-ink-muted">
        <span>Kèo có phí:</span>
        <TextLink href="/payments">Thanh toán</TextLink>
        <TextLink href="/refunds">Hoàn tiền</TextLink>
      </p>

      <section aria-labelledby="activity-heading" className="space-y-3">
        <h2 id="activity-heading" className="sr-only">
          {VIEWS[current].heading}
        </h2>
        {current === "hosted" && publish && items.length > 0 && (
          <Link href="/matches/new" className={cn(buttonVariants({ variant: "primary" }), "max-sm:w-full")}>
            <Plus aria-hidden="true" />
            Tạo kèo
          </Link>
        )}
        {items.length > 0 ? (
          <ul className="space-y-2">
            {items.map((item) => (
              <ActivityRow key={`${item.matchId}-${item.participationId ?? "host"}`} item={item} now={now} hosted={current === "hosted"} />
            ))}
          </ul>
        ) : (
          <EmptyActivity view={current} publish={publish} />
        )}
      </section>
    </div>
  );
}

/** One match: when (venue time), what and where, and where the player stands. The title opens the match. */
function ActivityRow({ item, now, hosted }: { item: ActivityItem; now: Date; hosted: boolean }) {
  const format = labelOf(FORMATS, item.format);
  return (
    <li className="relative grid gap-x-6 has-[a:hover]:border-ink-muted gap-y-2 border border-border bg-card p-4 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:items-center sm:p-5">
      <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 sm:block">
        <span className="font-display text-[1.5rem] leading-none font-bold tabular-nums text-ink">
          {formatTimeRange(item.startAt, item.endAt, item.timeZone)}
        </span>
        <span className="text-sm font-semibold text-ink-muted sm:mt-1.5 sm:block">{formatMatchDay(item.startAt, item.timeZone, now)}</span>
      </p>
      <div className="min-w-0 space-y-1">
        <h3 className="text-[1.0625rem] leading-snug font-semibold [overflow-wrap:anywhere] text-ink">
          {/* The link covers the whole row (as discovery tiles do); its name stays the title. */}
          <Link
            // The Host's matches open where the Host works on them: a draft to review and publish, a
            // published match to its requests and people (critique F5). Its public page is one link away.
            href={hosted ? `/matches/${item.matchId}/manage` : `/matches/${item.matchId}`}
            className="underline-offset-4 after:absolute after:inset-0 after:content-[''] hover:text-court-deep hover:underline"
          >
            {item.title}
          </Link>
        </h3>
        <p className="text-sm leading-snug [overflow-wrap:anywhere] text-ink-muted">
          {[item.venueName, item.area, format].filter(Boolean).join(" · ")}
        </p>
      </div>
      <ActivityStatus item={item} />
    </li>
  );
}

const EMPTY: Record<ActivityView, { title: string; body: string }> = {
  upcoming: {
    title: "Bạn chưa có kèo nào sắp tới",
    body: "Kèo bạn tham gia, hoặc đang chờ Host duyệt, sẽ hiện ở đây theo giờ bắt đầu. Tìm một kèo hợp trình độ và giờ chơi của bạn để bắt đầu.",
  },
  history: {
    title: "Chưa có kèo nào đã qua",
    body: "Kèo bạn đã chơi, đã hủy hoặc không được nhận sẽ nằm ở đây để bạn xem lại.",
  },
  hosted: {
    title: "Bạn chưa tổ chức kèo nào",
    body: "Kèo bạn tổ chức sẽ hiện ở đây, cả nháp, kèo sắp tới lẫn kèo đã qua. Để tổ chức kèo, tài khoản của bạn cần được Admin duyệt làm Host.",
  },
};

/** Nothing in this tab: say what will appear here, and the next step that fills it. */
function EmptyActivity({ view, publish }: { view: ActivityView; publish: boolean }) {
  return (
    <MascotPanel pose="wave" data-testid="activity-empty">
      <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">{EMPTY[view].title}</p>
      <p className="mt-2 max-w-[36rem] text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
        {view === "hosted" && publish
          ? "Bạn đã được duyệt làm Host. Kèo bạn tạo sẽ hiện ở đây, cả nháp lẫn kèo đã đăng."
          : EMPTY[view].body}
      </p>
      <div className="mt-4">
        {view === "upcoming" ? (
          <Link href="/matches" className={buttonVariants({ variant: "court" })}>
            Tìm kèo
            <ArrowRight aria-hidden="true" />
          </Link>
        ) : view === "history" ? (
          <TextLink href="/activity">Xem kèo sắp tới</TextLink>
        ) : publish ? (
          <Link href="/matches/new" className={buttonVariants({ variant: "primary" })}>
            <Plus aria-hidden="true" />
            Tạo kèo
          </Link>
        ) : (
          <TextLink href="/profile/organizer">Gửi đơn tổ chức kèo</TextLink>
        )}
      </div>
    </MascotPanel>
  );
}

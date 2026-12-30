import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { TrackView } from "@/components/analytics/track-view";
import { FormStatus } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { FilterPanel, TimeChips } from "@/components/matches/match-filters";
import { MatchList } from "@/components/matches/match-list";
import { RecommendedMatches } from "@/components/matches/recommended-matches";
import { buttonVariants } from "@/components/ui/button";
import { OnboardingPrompt } from "@/components/players/onboarding-prompt";
import { getRecommendations, searchMatches } from "@/lib/matches/data";
import { activeFilterCount, filterSearch, matchesHref, parseFilters, type MatchFilters } from "@/lib/matches/filters";
import { levelRank } from "@/lib/matches/labels";
import { getOwnProfile, getVenueAreas } from "@/lib/players/current";
import { getSession } from "@/lib/session/session";
import { isLiveSession } from "@/lib/session/options";
import { PageTitle } from "@/components/app/page-title";

export const metadata: Metadata = { title: "Tìm kèo · Badminton Hub" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const FILTER_KEYS = ["from", "to", "area", "format", "minLevel", "maxLevel", "maxCostMinor"];

/** A missing profile must not break browsing: the prompt and recommendations are extras, so a failed read leaves them out. */
async function profileOrNull() {
  try {
    return await getOwnProfile();
  } catch (error) {
    unstable_rethrow(error);
    console.warn("Could not load the profile for /matches", error);
    return null;
  }
}

/*
 * Match discovery (plan F5): who is playing tonight, at my level, where I play. Guests see the same
 * list as players; a finished profile adds "Gợi ý cho bạn" above it, an unfinished one the prompt
 * to finish (F4), and a guest an invitation to sign in for them. Recommendations hide while
 * filtering, so filtered results are not mixed with them.
 */
export default async function MatchesPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const filters = parseFilters(params);
  // The filter form sends every field, empty ones too, and a reversed level range is swapped: settle on
  // the clean URL so links, the form and the back button agree.
  const canonical = FILTER_KEYS.every((key) => !(key in params) || params[key] === String(filters[key as keyof typeof filters]));
  if (!canonical) redirect(matchesHref(filters, {}));

  const now = new Date();
  const filtering = activeFilterCount(filters) > 0 || Boolean(filters.from || filters.to);
  const signedIn = isLiveSession(await getSession());
  const profile = await profileOrNull();
  const complete = profile?.status === "COMPLETE";
  const [page, recommendations, areas] = await Promise.all([
    searchMatches(filters),
    complete && !filtering ? getRecommendations() : Promise.resolve([]),
    getVenueAreas(),
  ]);
  const myLevel = complete && profile.skillLevel ? levelRank(profile.skillLevel) : null;

  return (
    <div className="space-y-8">
      {/* Funnel (F11): each list a signed-in player looks at, keyed by its filters so a new search is a new view. */}
      {signedIn && <TrackView key={matchesHref(filters, {})} eventType="SearchSubmitted" />}
      <div className="space-y-4">
        {params.onboarded === "1" && (
          <FormStatus>
            Hồ sơ đã hoàn tất. Giờ bạn có thể tham gia kèo. <TextLink href="/profile">Xem hồ sơ của bạn</TextLink>
          </FormStatus>
        )}
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <PageTitle>Tìm kèo</PageTitle>
          <TextLink href="/venues">Xem các sân</TextLink>
        </div>
        {profile && !complete && <OnboardingPrompt profile={profile} next="/matches" />}
      </div>

      <RecommendedMatches items={recommendations} now={now} />
      {!signedIn && !filtering && <GuestInvite />}

      <section aria-labelledby="list-heading" className="space-y-4">
        <h2 id="list-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
          {filtering ? "Kèo khớp bộ lọc" : "Kèo sắp diễn ra"}
        </h2>
        <TimeChips filters={filters} now={now} />
        <FilterPanel filters={filters} areas={areas} myLevel={myLevel} />
        {/* Said once for the list, not on every tile (MA-BR11). */}
        {page.items.some((match) => match.feeMinor > 0) && (
          <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Kèo có phí: trả trực tiếp cho Host. Badminton Hub không giữ hay xác nhận tiền.
          </p>
        )}
        {page.items.length > 0 ? (
          <MatchList initial={page} search={filterSearch(filters)} now={now.toISOString()} />
        ) : (
          <EmptyList filters={filters} />
        )}
      </section>
    </div>
  );
}

/** Where a player would see "Gợi ý cho bạn": what a profile unlocks, so a guest knows it exists. */
function GuestInvite() {
  return (
    <div className="flex flex-col gap-4 border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-ink">Muốn thấy kèo hợp với bạn trước?</p>
        <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
          Tạo tài khoản và hồ sơ người chơi để được gợi ý kèo theo trình độ, khu vực, giờ chơi và thể thức của bạn, kèm lý do vì sao hợp.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
        <Link href="/register" className={buttonVariants({ variant: "court" })}>
          Đăng ký
          <ArrowRight aria-hidden="true" />
        </Link>
        <TextLink href="/login?next=%2Fmatches">Đăng nhập</TextLink>
      </div>
    </div>
  );
}

/** Nothing to show: say why, and the next step that fits what is set. */
function EmptyList({ filters }: { filters: MatchFilters }) {
  const timed = Boolean(filters.from || filters.to);
  const panel = activeFilterCount(filters) > 0;
  const advice =
    timed && panel
      ? "Thử chọn “Tất cả” ở phần thời gian, hoặc bỏ bớt một bộ lọc bằng dấu × ở trên."
      : timed
        ? "Khoảng thời gian này chưa có kèo. Thử xem mọi thời gian."
        : "Thử bỏ bớt một bộ lọc bằng dấu × ở trên.";
  return (
    <div className="border border-border bg-card p-5 sm:p-6">
      <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">
        {timed || panel ? "Không có kèo nào khớp bộ lọc này" : "Chưa có kèo nào sắp diễn ra"}
      </p>
      <p className="mt-2 max-w-[36rem] text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
        {timed || panel
          ? advice
          : "Khi Host đăng kèo, kèo sẽ hiện ở đây theo giờ bắt đầu. Trong lúc chờ, xem các sân để biết nơi có thể chơi."}
      </p>
      <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
        {timed && panel && <TextLink href={matchesHref(filters, { from: undefined, to: undefined })}>Xem mọi thời gian</TextLink>}
        {timed && !panel && <TextLink href="/matches">Xem kèo mọi thời gian</TextLink>}
        {panel && <TextLink href="/matches">Xem tất cả kèo</TextLink>}
        {!timed && !panel && <TextLink href="/venues">Xem các sân</TextLink>}
      </p>
    </div>
  );
}

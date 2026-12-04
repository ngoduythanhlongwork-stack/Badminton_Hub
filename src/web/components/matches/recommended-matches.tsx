import { TextLink } from "@/components/form/text-link";
import type { Recommendation } from "@/lib/matches/data";
import { MatchCard } from "./match-card";

/*
 * "Gợi ý cho bạn" (shape, F5): the best match featured with a shuttle outline (The One Cork Rule:
 * the recommended match) and all its reasons, two more beside it with their first two. The line under
 * the heading says where the reasons come from, so the ranking is explainable, not magic (V1).
 */
export function RecommendedMatches({ items, now }: { items: Recommendation[]; now: Date }) {
  if (items.length === 0) return null;
  const [featured, ...rest] = items;
  return (
    <section aria-labelledby="recommended-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="recommended-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
          Gợi ý cho bạn
        </h2>
        <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
          Xếp theo trình độ, khu vực, giờ chơi và thể thức trong hồ sơ của bạn. <TextLink href="/profile/edit">Sửa hồ sơ</TextLink>
        </p>
      </div>
      {/* Three equal columns: a featured tile spanning two rows was half empty (critique F2). */}
      <ul className="grid gap-2.5 lg:grid-cols-3">
        <li className="flex min-w-0">
          <MatchCard match={featured.match} reasons={featured.reasons} now={now} featured showDay />
        </li>
        {rest.map((item) => (
          <li key={item.match.id} className="flex min-w-0">
            <MatchCard match={item.match} reasons={item.reasons} now={now} showDay />
          </li>
        ))}
      </ul>
    </section>
  );
}

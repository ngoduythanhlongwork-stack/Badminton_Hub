import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormStatus } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { OnboardingPrompt } from "@/components/players/onboarding-prompt";
import { PlayerSummary } from "@/components/players/player-summary";
import { buttonVariants } from "@/components/ui/button";
import { EXPERIENCES, FORMATS, GENDERS, labelOf, labelsOf, PLAY_STYLES, USUAL_PERIODS } from "@/lib/players/labels";
import { getMe, getMyBadges, getOwnProfile } from "@/lib/players/current";
import { BadgeSection } from "@/components/players/badges";
import { PageTitle } from "@/components/app/page-title";

export const metadata: Metadata = { title: "Hồ sơ của bạn · Badminton Hub" };

type SearchParams = Promise<{ saved?: string }>;

const CONFIDENCE = {
  NEW: "Chưa đủ góp ý sau trận để xác nhận (cần từ 3 kèo).",
  DEVELOPING: "Đang được xác nhận qua góp ý sau trận.",
  ESTABLISHED: "Đã có góp ý từ 10 kèo trở lên.",
} as const;

function formatDate(value: string | null): string {
  if (!value) return "Chưa điền";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export default async function ProfilePage({ searchParams }: { searchParams: SearchParams }) {
  const [me, profile] = await Promise.all([getMe(), getOwnProfile()]);
  if (!me || !profile) redirect("/login?next=%2Fprofile");

  if (profile.status !== "COMPLETE" || !profile.displayName || !profile.skillLevel) {
    return (
      <section className="max-w-[48rem] space-y-6">
        <PageTitle>Hồ sơ của bạn</PageTitle>
        <OnboardingPrompt profile={profile} next="/profile" />
      </section>
    );
  }

  const saved = (await searchParams).saved === "1";
  const badges = await getMyBadges();
  const rows: [string, string][] = [
    ["Thể thức", labelsOf(FORMATS, profile.preferredFormats)],
    ["Kiểu chơi", labelsOf(PLAY_STYLES, profile.playStyles)],
    ["Buổi chơi", labelsOf(USUAL_PERIODS, profile.usualPeriods)],
    ["Khu vực", profile.regularArea ?? "Chưa điền"],
    ["Đã chơi cầu lông", labelOf(EXPERIENCES, profile.experience) ?? "Chưa điền"],
    ["Xác nhận trình độ", CONFIDENCE[profile.skillConfidence]],
    ["Ngày sinh", formatDate(profile.dateOfBirth)],
    ["Giới tính", labelOf(GENDERS, profile.gender) ?? "Chưa chọn"],
    ["Email", me.account.email],
  ];

  return (
    <div className="max-w-[48rem] space-y-8">
      {saved && <FormStatus>Đã lưu hồ sơ.</FormStatus>}
      <PlayerSummary
        as="h1"
        own
        player={{
          displayName: profile.displayName,
          skillLevel: profile.skillLevel,
          reliability: profile.reliability,
          matchCount: profile.matchCount,
          avatar: profile.avatarUrl,
          skillConfidence: profile.skillConfidence,
        }}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link href="/profile/edit" className={buttonVariants({ variant: "court" })}>
          <Pencil aria-hidden="true" />
          Sửa hồ sơ
        </Link>
        <p className="flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem] text-ink-muted sm:ml-4">
          <TextLink href={`/players/${profile.accountId}`}>Xem hồ sơ công khai</TextLink>
          <TextLink href="/profile/organizer">Tổ chức kèo</TextLink>
          <TextLink href="/profile/analysis">Phân tích video</TextLink>
        </p>
      </div>
      <BadgeSection
        own
        badges={badges}
        intro={
          <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink-muted">
            {profile.badgesPublic ? (
              "Người khác thấy các huy hiệu bạn đã đạt trên hồ sơ công khai. Huy hiệu chưa đạt chỉ bạn thấy."
            ) : (
              <>
                Chỉ bạn thấy. <TextLink href="/profile/edit#showcase-heading">Cho người khác thấy huy hiệu đã đạt</TextLink>
              </>
            )}
          </p>
        }
      />
      <section aria-labelledby="private-heading" className="space-y-3">
        <h2 id="private-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
          Chỉ bạn thấy
        </h2>
        <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink-muted">
          Những thông tin này dùng để gợi ý kèo cho bạn. Người khác chỉ thấy tên, hình đại diện, trình độ, độ tin cậy, số kèo đã chơi và huy
          hiệu đã đạt nếu bạn bật.
        </p>
        <dl className="border border-border bg-card">
          {rows.map(([term, value]) => (
            <div
              key={term}
              className="grid gap-1 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4 sm:px-5"
            >
              <dt className="text-[0.9375rem] text-ink-muted">{term}</dt>
              <dd className="text-[0.9375rem] font-medium [overflow-wrap:anywhere] text-ink">{value || "Chưa điền"}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { FormStatus } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { OnboardingPrompt } from "@/components/players/onboarding-prompt";
import { getOwnProfile } from "@/lib/players/current";

export const metadata: Metadata = { title: "Tìm kèo · Badminton Hub" };

type SearchParams = Promise<{ onboarded?: string }>;

/** A missing profile must not break browsing: the prompt is a nudge, so a failed read just leaves it out. */
async function profileOrNull() {
  try {
    return await getOwnProfile();
  } catch (error) {
    unstable_rethrow(error);
    console.warn("Could not load the profile for the onboarding prompt", error);
    return null;
  }
}

/*
 * Temporary until F5 (match discovery) replaces it: login and onboarding land here, so the route
 * must exist. It says plainly what is coming instead of showing invented matches. F5 must keep the
 * onboarding prompt and the ?onboarded=1 confirmation.
 */
export default async function MatchesPage({ searchParams }: { searchParams: SearchParams }) {
  const [profile, params] = await Promise.all([profileOrNull(), searchParams]);
  return (
    <section className="max-w-[48rem] space-y-6">
      {params.onboarded === "1" && (
        <FormStatus>
          Hồ sơ đã hoàn tất. Giờ bạn có thể tham gia kèo. <TextLink href="/profile">Xem hồ sơ của bạn</TextLink>
        </FormStatus>
      )}
      <h1 className="font-display text-[2.5rem] leading-none font-bold text-ink">Tìm kèo</h1>
      {profile && profile.status !== "COMPLETE" && <OnboardingPrompt profile={profile} next="/matches" />}
      <p className="max-w-[40rem] text-lg leading-relaxed text-ink-muted">
        Danh sách kèo đang được hoàn thiện. Khi xong, đây là nơi bạn lọc kèo theo trình độ, khu vực và giờ chơi, và xem vì sao mỗi kèo hợp
        với bạn.
      </p>
    </section>
  );
}

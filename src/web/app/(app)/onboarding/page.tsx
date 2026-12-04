import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { internalPath } from "@/lib/navigation";
import { getOwnProfile, getVenueAreas } from "@/lib/players/current";
import { stepToShow, STEPS } from "@/lib/players/profile";

type SearchParams = Promise<{ step?: string | string[]; next?: string | string[] }>;

function one(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

// The step is in the title so Next's route announcer says which step the player moved to.
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const profile = await getOwnProfile();
  if (!profile) return { title: "Tạo hồ sơ · Badminton Hub" };
  const step = stepToShow(one((await searchParams).step), profile);
  return { title: `Bước ${step}: ${STEPS[step - 1].title} · Tạo hồ sơ · Badminton Hub` };
}

export default async function OnboardingPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = internalPath(one(params.next));
  const profile = await getOwnProfile();
  if (!profile) redirect("/login?next=%2Fonboarding");
  // A finished profile is edited from /profile, where the date of birth is shown as fixed.
  if (profile.status === "COMPLETE") redirect(next ?? "/profile");
  const step = stepToShow(one(params.step), profile);
  const areas = step === 3 ? await getVenueAreas() : [];
  return <OnboardingFlow step={step} profile={profile} areas={areas} next={next} />;
}

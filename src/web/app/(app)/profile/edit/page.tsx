import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileEditForm } from "@/components/players/profile-edit-form";
import { getOwnProfile, getVenueAreas } from "@/lib/players/current";
import { PageTitle } from "@/components/app/page-title";

export const metadata: Metadata = { title: "Sửa hồ sơ · Badminton Hub" };

export default async function EditProfilePage() {
  const profile = await getOwnProfile();
  if (!profile) redirect("/login?next=%2Fprofile%2Fedit");
  // Before onboarding is complete, the step-by-step flow is the way in (it also asks the date of birth).
  if (profile.status !== "COMPLETE" || !profile.dateOfBirth) redirect("/onboarding?next=%2Fprofile");
  const [year, month, day] = profile.dateOfBirth.split("-");
  return (
    <div className="max-w-[40rem]">
      <PageTitle className="mb-8">Sửa hồ sơ</PageTitle>
      <ProfileEditForm profile={profile} areas={await getVenueAreas()} dateOfBirth={`${day}/${month}/${year}`} />
    </div>
  );
}

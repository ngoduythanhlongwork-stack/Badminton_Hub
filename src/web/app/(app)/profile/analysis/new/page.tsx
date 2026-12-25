import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NewAnalysis } from "@/components/analysis/new-analysis";
import { PageTitle } from "@/components/app/page-title";
import { getMe } from "@/lib/players/current";

export const metadata: Metadata = { title: "Phân tích video mới · Badminton Hub" };

export default async function NewAnalysisPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=%2Fprofile%2Fanalysis%2Fnew");

  return (
    <div className="space-y-6">
      <PageTitle>Phân tích video mới</PageTitle>
      <NewAnalysis owner={me.account.id} />
    </div>
  );
}

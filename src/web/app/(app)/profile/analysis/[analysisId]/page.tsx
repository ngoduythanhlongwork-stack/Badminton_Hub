import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AnalysisViewer } from "@/components/analysis/analysis-viewer";
import { getMe } from "@/lib/players/current";

export const metadata: Metadata = { title: "Kết quả phân tích · Badminton Hub" };

type Params = Promise<{ analysisId: string }>;

/** The analysis itself is in the browser's own storage, so the page is found or not on the client. */
export default async function AnalysisResultPage({ params }: { params: Params }) {
  const { analysisId } = await params;
  const me = await getMe();
  if (!me) redirect(`/login?next=${encodeURIComponent(`/profile/analysis/${analysisId}`)}`);

  return <AnalysisViewer owner={me.account.id} id={analysisId} />;
}

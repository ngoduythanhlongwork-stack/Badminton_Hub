import { CircleCheck, CircleSlash, Clock, Plus, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/app/page-title";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { OrganizerForm } from "@/components/host/organizer-form";
import { OnboardingPrompt } from "@/components/players/onboarding-prompt";
import { buttonVariants } from "@/components/ui/button";
import type { OrganizerApplication } from "@/lib/matches/authoring";
import { getMyApplication, mayPublish } from "@/lib/matches/hosting";
import { getOwnProfile } from "@/lib/players/current";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tổ chức kèo · Badminton Hub" };

type SearchParams = Promise<{ sent?: string }>;

const DAY = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

/*
 * "Tổ chức kèo" (plan F7): where the player's organizer application stands, and the one next step
 * from there. Hosting is a capability of the same account (PRD §5): an Admin approves it once, then
 * the player draws up matches. proxy.ts sends guests to log in; /matches/new sends players here.
 */
export default async function OrganizerPage({ searchParams }: { searchParams: SearchParams }) {
  const [profile, publish, application] = await Promise.all([getOwnProfile(), mayPublish(), getMyApplication()]);
  const sent = (await searchParams).sent === "1";
  const complete = profile?.status === "COMPLETE";

  return (
    <div className="max-w-[48rem] space-y-6">
      <PageTitle>Tổ chức kèo</PageTitle>
      <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
        Host là người chơi được Admin duyệt để đăng kèo. Bạn tự đặt sân bên ngoài Badminton Hub, rồi đăng kèo ở đây để tìm người chơi cùng,
        duyệt yêu cầu tham gia và báo cho mọi người khi có thay đổi.
      </p>
      {sent && application?.status === "PENDING" && <DoneNotice>Đã gửi đơn. Admin sẽ xem và trả lời ở trang này.</DoneNotice>}
      <section aria-labelledby="application-heading" className="space-y-4 border border-border bg-card p-4 sm:p-6">
        <h2 id="application-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
          Đơn tổ chức kèo
        </h2>
        <Status publish={publish} application={application} complete={complete} />
        {!complete && profile && <OnboardingPrompt profile={profile} next="/profile/organizer" />}
        {complete && !publish && application?.status !== "PENDING" && (
          <OrganizerForm reason={application?.status === "REJECTED" ? application.reason : ""} contact={application?.contact ?? ""} />
        )}
      </section>
    </div>
  );
}

function Status({ publish, application, complete }: { publish: boolean; application: OrganizerApplication | null; complete: boolean }) {
  if (publish) {
    return (
      <div className="space-y-4">
        <Line icon={CircleCheck} tone="text-court" title="Bạn có thể tổ chức kèo">
          Tạo kèo, lưu nháp để xem lại, rồi đăng khi đã sẵn sàng.
        </Line>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
          <Link href="/matches/new" className={cn(buttonVariants({ variant: "primary" }), "max-sm:w-full")}>
            <Plus aria-hidden="true" />
            Tạo kèo
          </Link>
          <TextLink href="/activity?view=hosted">Xem các kèo bạn tổ chức</TextLink>
        </div>
      </div>
    );
  }
  if (!complete) {
    return (
      <Line icon={Clock} tone="text-ink-muted" title="Hoàn tất hồ sơ trước khi gửi đơn">
        Admin xem trình độ và khu vực chơi trong hồ sơ của bạn khi duyệt đơn.
      </Line>
    );
  }
  switch (application?.status) {
    case "PENDING":
      return (
        <div className="space-y-4">
          <Line icon={Clock} tone="text-ink" title="Đơn đang chờ Admin duyệt">
            Gửi ngày {DAY.format(new Date(application.submittedAt))}. Kết quả sẽ hiện ở trang này.
          </Line>
          <Sent application={application} />
        </div>
      );
    case "REJECTED":
      return (
        <Line icon={CircleSlash} tone="text-destructive" title="Đơn chưa được duyệt">
          <Rationale application={application} />
          Bạn có thể sửa lại và gửi đơn mới.
        </Line>
      );
    case "APPROVED":
    case "REVOKED":
      // Approved without the permission means an Admin took it back since (RevokeOrganizer).
      return (
        <Line icon={CircleSlash} tone="text-destructive" title="Quyền tổ chức kèo đã bị thu hồi">
          <Rationale application={application} />
          Bạn có thể gửi đơn mới để Admin xem xét lại.
        </Line>
      );
    default:
      return (
        <Line icon={Clock} tone="text-ink-muted" title="Bạn chưa gửi đơn">
          Admin sẽ đọc câu trả lời của bạn rồi duyệt hoặc từ chối.
        </Line>
      );
  }
}

function Rationale({ application }: { application: OrganizerApplication }) {
  const rationale = application.reviewRationale.trim();
  if (!rationale) return null;
  return (
    <span className="mb-1 block text-ink">
      Admin ghi: <span className="[overflow-wrap:anywhere]">{rationale}</span>
    </span>
  );
}

/** What the player sent, so they can check it while they wait. */
function Sent({ application }: { application: OrganizerApplication }) {
  return (
    <dl className="border-t border-border">
      {[
        ["Bạn viết", application.reason],
        ["Liên hệ", application.contact],
      ].map(([term, value]) => (
        <div key={term} className="grid gap-1 border-b border-border py-3 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
          <dt className="text-[0.9375rem] text-ink-muted">{term}</dt>
          <dd className="text-[0.9375rem] leading-relaxed font-medium whitespace-pre-line [overflow-wrap:anywhere] text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A state: icon and words, never colour alone (DESIGN.md, Status lines). */
function Line({ icon: Icon, tone, title, children }: { icon: LucideIcon; tone: string; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className={cn("mt-1 size-6 shrink-0", tone)} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="text-[1.0625rem] leading-snug font-semibold text-ink">{title}</p>
        <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">{children}</p>
      </div>
    </div>
  );
}

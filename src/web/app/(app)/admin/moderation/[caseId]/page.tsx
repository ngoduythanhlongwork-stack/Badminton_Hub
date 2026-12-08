import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { assignCase } from "@/app/(app)/admin/actions";
import { PageTitle } from "@/components/app/page-title";
import { CaseSubjectPreview, subjectPeople } from "@/components/admin/case-subject";
import { CommandButton } from "@/components/admin/command-panel";
import { AttendanceFix, CaseDecision, ReviewFix } from "@/components/admin/commands";
import { AdminSection, Facts } from "@/components/admin/queue";
import { DoneNotice } from "@/components/form/done-notice";
import { getCase, whoIs } from "@/lib/admin/data";
import { AUDIT_ACTION, CASE_REASON, CASE_STATUS, formatStamp, SUBJECT_TYPE } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/require";
import { getMe } from "@/lib/players/current";

export const metadata: Metadata = { title: "Báo cáo vi phạm · Quản trị · Badminton Hub" };

type Params = Promise<{ caseId: string }>;
type SearchParams = Promise<{ done?: string; at?: string }>;

const DONE: Record<string, string> = {
  assigned: "Bạn đã nhận xử lý báo cáo này.",
  decided: "Đã ghi quyết định. Báo cáo chờ sửa dữ liệu trước khi đóng; hai bên có 7 ngày để kháng nghị.",
  closed: "Đã ghi quyết định và đóng báo cáo. Hai bên có 7 ngày để kháng nghị.",
  corrected: "Đã sửa dữ liệu và đóng báo cáo.",
};

const NOTE = "text-[0.9375rem] leading-relaxed text-pretty text-ink-muted";

function AccountLink({ id, name, manage }: { id: string; name: string; manage: boolean }) {
  return manage ? (
    <Link href={`/admin/accounts/${id}`} className="font-semibold text-court underline underline-offset-4 hover:text-court-deep">
      {name}
    </Link>
  ) : (
    <span className="font-semibold">{name}</span>
  );
}

/*
 * One moderation case (plan F10): the report, what was reported (read live from its module), the one
 * thing the admin can do next, and the audit timeline, oldest first. A case is held by one admin from
 * "Nhận xử lý" until it is decided; a decision about attendance or a review can stay open for the
 * correction, which then closes it.
 */
export default async function CasePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const access = await requireAdmin("moderation");
  const { caseId } = await params;
  const [detail, me, query] = await Promise.all([getCase(caseId), getMe(), searchParams]);
  if (!detail) notFound();
  const item = detail.case;
  const myId = me?.account.id ?? "";
  const names = await whoIs([
    item.reporterId,
    ...(item.targetActorId ? [item.targetActorId] : []),
    ...(item.assigneeId ? [item.assigneeId] : []),
    ...detail.audit.map((entry) => entry.actorId),
    ...subjectPeople(detail.subject),
  ]);
  const name = (id: string) => (id === myId ? "Bạn" : (names.get(id) ?? "Không rõ"));
  const party = item.reporterId === myId || item.targetActorId === myId;
  const mine = item.assigneeId === myId;
  const correctable = item.subjectType === "ATTENDANCE" || item.subjectType === "REVIEW";
  const done = query.done ? DONE[query.done] : undefined;

  let next;
  if (item.status === "SUBMITTED" || item.status === "REOPENED") {
    next = party ? (
      <p className={NOTE}>Bạn là một bên của báo cáo này nên không nhận xử lý được. Để Admin khác xử lý.</p>
    ) : (
      <div className="space-y-3">
        <p className={NOTE}>Nhận xử lý thì chỉ bạn ghi được quyết định cho báo cáo này.</p>
        <CommandButton label="Nhận xử lý" pending="Đang nhận…" action={assignCase} fields={{ caseId: item.id }} />
      </div>
    );
  } else if (item.status === "IN_REVIEW") {
    next = mine ? (
      <CaseDecision caseId={item.id} correctable={correctable} />
    ) : (
      <p className={NOTE}>
        {name(item.assigneeId ?? "")} đang xử lý báo cáo này. Mỗi báo cáo chỉ một Admin xử lý từ lúc nhận tới lúc quyết định.
      </p>
    );
  } else if (item.status === "DECIDED") {
    const subject = detail.subject;
    if (!mine) next = <p className={NOTE}>Đã có quyết định. Chỉ Admin đã quyết định mới sửa dữ liệu được.</p>;
    else if (subject?.kind === "ATTENDANCE")
      next = (
        <div className="space-y-3">
          <p className={NOTE}>Sửa được trong 30 ngày sau khi kèo kết thúc.</p>
          <AttendanceFix
            caseId={item.id}
            subjectId={item.subjectId}
            current={
              subject.status === "CHECKED_IN" || subject.status === "NO_SHOW" || subject.status === "UNKNOWN" ? subject.status : null
            }
          />
        </div>
      );
    else if (subject?.kind === "REVIEW")
      next = (
        <div className="space-y-3">
          <p className={NOTE}>Sửa được trong 30 ngày sau khi kèo kết thúc.</p>
          <ReviewFix
            caseId={item.id}
            subjectId={item.subjectId}
            current={{
              matchQuality: subject.matchQuality,
              hostRating: subject.hostRating,
              skillFeedback: subject.skillFeedback,
              tags: subject.tags,
            }}
          />
        </div>
      );
    else
      next = (
        <p className={NOTE}>
          {correctable
            ? "Đã có quyết định, nhưng không đọc được dữ liệu cần sửa: có thể nó đã bị xóa."
            : "Đã có quyết định. Báo cáo loại này không có dữ liệu cần sửa."}
        </p>
      );
  } else {
    next = <p className={NOTE}>Báo cáo đã đóng. Nếu một bên kháng nghị trong 7 ngày, báo cáo sẽ mở lại ở hàng đợi.</p>;
  }

  return (
    <div className="max-w-[52rem] space-y-10">
      {done && <DoneNotice key={`${query.done}-${query.at ?? ""}`}>{done}</DoneNotice>}

      <header className="space-y-3">
        <PageTitle className="text-balance">
          {SUBJECT_TYPE[item.subjectType]} · {CASE_REASON[item.reason]}
        </PageTitle>
        <p className="text-ink-muted tabular-nums">Gửi lúc {formatStamp(item.createdAt)}</p>
      </header>

      <Facts
        items={[
          { term: "Trạng thái", testId: "case-status", value: <span className="font-semibold">{CASE_STATUS[item.status]}</span> },
          {
            term: "Người báo cáo",
            value: <AccountLink id={item.reporterId} name={name(item.reporterId)} manage={access.manageAccounts} />,
          },
          ...(item.targetActorId
            ? [
                {
                  term: "Người bị báo cáo",
                  value: <AccountLink id={item.targetActorId} name={name(item.targetActorId)} manage={access.manageAccounts} />,
                },
              ]
            : []),
          { term: "Chuyện đã xảy ra", value: <span className="whitespace-pre-line">{item.description}</span> },
          ...(item.evidenceRef ? [{ term: "Mã tham chiếu", value: item.evidenceRef }] : []),
          { term: "Người xử lý", value: item.assigneeId ? name(item.assigneeId) : <span className="text-ink-muted">Chưa có</span> },
          ...(item.decision ? [{ term: "Quyết định", value: <span className="whitespace-pre-line">{item.decision}</span> }] : []),
          ...(item.linkedCaseId
            ? [
                {
                  term: "Báo cáo trước đó",
                  value: (
                    <Link
                      href={`/admin/moderation/${item.linkedCaseId}`}
                      className="font-semibold text-court underline underline-offset-4 hover:text-court-deep"
                    >
                      Cùng nội dung, chưa xong
                    </Link>
                  ),
                },
              ]
            : []),
        ]}
      />

      <CaseSubjectPreview subject={detail.subject} subjectId={item.subjectId} names={names} />

      <AdminSection id="next-heading" title="Xử lý">
        {next}
      </AdminSection>

      <AdminSection id="audit-heading" title="Lịch sử xử lý">
        {detail.audit.length === 0 ? (
          <p className={NOTE}>Chưa có ai xử lý báo cáo này.</p>
        ) : (
          <ol aria-label="Lịch sử xử lý" className="divide-y divide-border border border-border bg-card">
            {detail.audit.map((entry, index) => (
              <li key={`${entry.createdAt}-${index}`} className="space-y-1.5 px-4 py-3">
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-semibold text-ink">{AUDIT_ACTION[entry.action] ?? entry.action}</span>
                  <span className="text-ink-muted">{name(entry.actorId)}</span>
                  <span className="text-[0.875rem] text-ink-muted tabular-nums">{formatStamp(entry.createdAt)}</span>
                </p>
                <p className="text-[0.875rem] text-ink-muted">
                  {CASE_STATUS[entry.beforeState as keyof typeof CASE_STATUS] ?? entry.beforeState} →{" "}
                  {CASE_STATUS[entry.afterState as keyof typeof CASE_STATUS] ?? entry.afterState}
                </p>
                {entry.reason && entry.action !== "ASSIGN" && (
                  <p className="leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink">{entry.reason}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </AdminSection>
    </div>
  );
}

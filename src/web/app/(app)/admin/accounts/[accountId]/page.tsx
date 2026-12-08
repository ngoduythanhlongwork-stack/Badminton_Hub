import { Ban, CircleCheck, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/page-title";
import { ApplicationDecision, RevokeOrganizer, StateChange } from "@/components/admin/commands";
import { AdminSection, Facts } from "@/components/admin/queue";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { displayNames, getAdminAccount } from "@/lib/admin/data";
import { ACCOUNT_STATE, APPLICATION_STATUS, formatStamp, PERMISSION_LABEL, type AccountState } from "@/lib/admin/labels";
import { requireAccountAccess } from "@/lib/admin/require";
import { getMe } from "@/lib/players/current";

export const metadata: Metadata = { title: "Tài khoản · Quản trị · Badminton Hub" };

type Params = Promise<{ accountId: string }>;
type SearchParams = Promise<{ done?: string; at?: string }>;

const DONE: Record<string, string> = {
  approved: "Đã duyệt đơn. Người này tạo kèo được ngay.",
  rejected: "Đã từ chối đơn. Người gửi đọc được lý do ở trang Tổ chức kèo.",
  revoked: "Đã thu hồi quyền tổ chức kèo.",
  "state-active": "Tài khoản đã chuyển sang Hoạt động.",
  "state-restricted": "Tài khoản đã chuyển sang Hạn chế: người này không gửi được đơn tổ chức kèo.",
  "state-suspended": "Đã khóa tài khoản. Mọi phiên đăng nhập của người này đã kết thúc.",
};

const STATE_ICON: Record<AccountState, typeof CircleCheck> = {
  ACTIVE: CircleCheck,
  UNVERIFIED: ShieldAlert,
  RESTRICTED: ShieldAlert,
  SUSPENDED: Ban,
};

/** What each state does today, in the backend's terms. */
const STATE_MEANING: Record<AccountState, string> = {
  ACTIVE: "Dùng mọi chức năng như bình thường.",
  UNVERIFIED: "Chưa xác minh email nên chưa đăng nhập được. Admin không đổi được trạng thái này.",
  RESTRICTED: "Không gửi được đơn tổ chức kèo; mọi việc khác vẫn như thường.",
  SUSPENDED: "Không đăng nhập được; mọi phiên đã kết thúc khi khóa.",
};

const NOTE = "text-[0.9375rem] leading-relaxed text-pretty text-ink-muted";

/*
 * One account as the console sees it (plan F10): who it is, its state and permissions, and its latest
 * organizer application. Approving, rejecting, revoking and changing state each open a panel that
 * asks for a reason and a confirmation. An admin cannot act on their own account (the API refuses).
 */
export default async function AdminAccountPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const access = await requireAccountAccess();
  const { accountId } = await params;
  const [account, me, query] = await Promise.all([getAdminAccount(accountId), getMe(), searchParams]);
  if (!account) notFound();
  const name = (await displayNames([account.id])).get(account.id);
  const self = me?.account.id === account.id;
  const application = account.organizerApplication;
  const organizes = account.permissions.some((grant) => grant.permission === "matches.publish.own");
  const done = query.done ? DONE[query.done] : undefined;
  const StateIcon = STATE_ICON[account.state];

  return (
    <div className="max-w-[52rem] space-y-10">
      {done && <DoneNotice key={`${query.done}-${query.at ?? ""}`}>{done}</DoneNotice>}

      <header className="space-y-2">
        <PageTitle className="[overflow-wrap:anywhere]">{name ?? account.email}</PageTitle>
        {name ? (
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-ink-muted">
            <span className="[overflow-wrap:anywhere]">{account.email}</span>
            <TextLink href={`/players/${account.id}`}>Trang công khai</TextLink>
          </p>
        ) : (
          <p className={NOTE}>Chưa có hồ sơ công khai.</p>
        )}
      </header>

      <Facts
        items={[
          {
            term: "Trạng thái",
            testId: "account-state",
            value: (
              <span className="inline-flex items-center gap-2 font-semibold">
                <StateIcon className={account.state === "ACTIVE" ? "size-5 text-court" : "size-5 text-ink"} aria-hidden="true" />
                {ACCOUNT_STATE[account.state]}
              </span>
            ),
          },
          { term: "Email xác minh", value: account.emailVerifiedAt ? formatStamp(account.emailVerifiedAt) : "Chưa xác minh" },
          { term: "Tạo tài khoản", value: formatStamp(account.createdAt) },
          {
            term: "Quyền",
            value:
              account.permissions.length === 0 ? (
                <span className="text-ink-muted">Không có quyền nào ngoài người chơi.</span>
              ) : (
                <ul className="space-y-1">
                  {account.permissions.map((grant) => (
                    <li key={`${grant.permission}-${grant.scopeType}-${grant.scopeId}`}>
                      {PERMISSION_LABEL[grant.permission] ?? grant.permission}
                    </li>
                  ))}
                </ul>
              ),
          },
        ]}
      />

      <AdminSection id="application-heading" title="Đơn tổ chức kèo">
        {application ? (
          <>
            <Facts
              items={[
                {
                  term: "Trạng thái",
                  testId: "organizer-application",
                  value: <span className="font-semibold">{APPLICATION_STATUS[application.status]}</span>,
                },
                { term: "Gửi lúc", value: formatStamp(application.submittedAt) },
                { term: "Vì sao muốn tổ chức", value: <span className="whitespace-pre-line">{application.reason}</span> },
                { term: "Liên hệ", value: application.contact },
                ...(application.reviewedAt
                  ? [
                      { term: "Xét lúc", value: formatStamp(application.reviewedAt) },
                      { term: "Lý do của Admin", value: <span className="whitespace-pre-line">{application.reviewRationale}</span> },
                    ]
                  : []),
              ]}
            />
            {access.reviewOrganizers && !self && application.status === "PENDING" && (
              <ApplicationDecision accountId={account.id} applicationId={application.id} />
            )}
          </>
        ) : (
          <p className={NOTE}>Người này chưa gửi đơn tổ chức kèo.</p>
        )}
        {access.reviewOrganizers && !self && organizes && <RevokeOrganizer accountId={account.id} />}
      </AdminSection>

      <AdminSection id="state-heading" title="Trạng thái tài khoản">
        <p className="text-base leading-relaxed text-pretty text-ink">
          <span className="font-semibold">{ACCOUNT_STATE[account.state]}.</span> {STATE_MEANING[account.state]}
        </p>
        {self ? (
          <p className={NOTE}>Bạn không thể đổi trạng thái tài khoản của chính mình.</p>
        ) : (
          account.state !== "UNVERIFIED" && (
            // Keyed by the state: after a change the page re-renders in place, and the panel must start closed and empty.
            <StateChange key={account.state} accountId={account.id} current={account.state} />
          )
        )}
      </AdminSection>
    </div>
  );
}

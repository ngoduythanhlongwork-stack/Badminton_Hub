import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { FormStatus } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { PlayerAvatar } from "@/components/players/player-summary";
import { EmailRemindersForm, UnblockForm } from "@/components/settings/settings-forms";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { getMe, getPublicPlayer } from "@/lib/players/current";
import { logout } from "../actions";
import { PageTitle } from "@/components/app/page-title";

export const metadata: Metadata = { title: "Cài đặt · Badminton Hub" };

type SearchParams = Promise<{ unblocked?: string }>;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-display text-[1.875rem] leading-none font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

const BLOCKED_DATE = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const me = await getMe();
  if (!me) redirect("/login?next=%2Fsettings");
  const client = await api();
  const [preferences, blocks] = await Promise.all([
    client.GET("/api/v1/me/notification-preferences").then(unwrap),
    client.GET("/api/v1/me/blocks").then(unwrap),
  ]);
  // The block list carries ids only; names come from public profiles, which may be gone.
  const blocked = await Promise.all(
    blocks.items.map(async (block) => ({
      ...block,
      player: await getPublicPlayer(block.accountId).catch((error: unknown) => {
        unstable_rethrow(error);
        console.warn("Could not load a blocked player's public profile", error);
        return null;
      }),
    })),
  );
  const unblocked = (await searchParams).unblocked === "1";

  return (
    <div className="max-w-[40rem] space-y-12">
      <PageTitle>Cài đặt</PageTitle>

      <Section id="notifications-heading" title="Thông báo">
        <EmailRemindersForm enabled={preferences.emailReminders} />
      </Section>

      <Section id="reports-heading" title="Báo cáo của tôi">
        <p className="text-[0.9375rem] leading-relaxed text-ink-muted">
          Báo cáo bạn đã gửi, kết quả Admin xử lý và kháng nghị trong 7 ngày. <TextLink href="/reports">Xem báo cáo của tôi</TextLink>
        </p>
      </Section>

      <Section id="blocked-heading" title="Người bạn đã chặn">
        {unblocked && <FormStatus>Đã bỏ chặn.</FormStatus>}
        {blocked.length === 0 ? (
          <p className="text-[0.9375rem] leading-relaxed text-ink-muted">Bạn chưa chặn ai.</p>
        ) : (
          <ul className="border border-border bg-card">
            {blocked.map(({ accountId, createdAt, player }) => {
              const name = player?.displayName ?? "Người chơi không còn hồ sơ công khai";
              return (
                <li key={accountId} className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 last:border-b-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar name={player?.displayName} avatar={player?.avatar} size="sm" />
                    <div className="min-w-0">
                      {player ? (
                        <Link href={`/players/${accountId}`} className="font-semibold [overflow-wrap:anywhere] text-ink underline-offset-4 hover:underline">
                          {name}
                        </Link>
                      ) : (
                        <p className="font-semibold text-ink-muted">{name}</p>
                      )}
                      <p className="text-sm text-ink-muted">Chặn từ {BLOCKED_DATE.format(new Date(createdAt))}</p>
                    </div>
                  </div>
                  <UnblockForm accountId={accountId} name={name} />
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section id="account-heading" title="Tài khoản">
        <p className="text-[0.9375rem] text-ink-muted">
          Đang đăng nhập bằng <strong className="font-semibold [overflow-wrap:anywhere] text-ink">{me.account.email}</strong>
        </p>
        <form action={logout}>
          <Button type="submit" variant="outline">
            <LogOut aria-hidden="true" />
            Đăng xuất
          </Button>
        </form>
      </Section>
    </div>
  );
}

"use client";

import { CircleCheck, CircleSlash, Clock, LoaderCircle, TriangleAlert, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cancelParticipation, joinMatch } from "@/app/(app)/matches/[matchId]/actions";
import { Mascot } from "@/components/app/mascot";
import { ChoiceGroup } from "@/components/form/choices";
import { FormAlert } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { useErrorFocus } from "@/components/form/use-error-focus";
import { HostContact } from "@/components/matches/host-contact";
import { Button, buttonVariants } from "@/components/ui/button";
import type { FormState } from "@/lib/actions/form";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { formatClock, formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { matchesHref } from "@/lib/matches/filters";
import { FEE_NOTE, feeText, JOIN_MODE, levelLabel, levelRange, openSlots, type Match } from "@/lib/matches/labels";
import {
  CANCEL_REASONS,
  cancelReason,
  JOIN_PANEL_ID,
  LATE_CANCEL_HOURS,
  OTHER_REASON,
  PARTICIPATION_STATUS,
  REASON_MAX,
  type JoinState,
  type Participation,
} from "@/lib/participations/join-state";
import { cn } from "@/lib/utils";

type PanelMatch = Pick<
  Match,
  "id" | "capacity" | "occupied" | "status" | "feeMinor" | "currency" | "minLevel" | "maxLevel" | "startAt" | "endAt" | "hostContact"
> & { venue: Pick<Match["venue"], "name" | "timeZone"> };

/*
 * Joining a match (plan F6), in the aside after the Host so the player has weighed who runs it.
 * Everything shown comes from the server: the page passes the state it read from the API, and after
 * a join or a cancel the page re-renders from the API's answer. While a request is out the button is
 * locked and says so; "Bạn đã tham gia" appears only once the API has confirmed it.
 */
export function JoinPanel({
  match,
  state,
  late,
  viewerLevel,
  now,
}: {
  match: PanelMatch;
  state: JoinState;
  /** Less than 6 hours before the start: cancelling now is a late cancellation (D-15). */
  late: boolean;
  viewerLevel: number | null;
  /** The server's clock for this render, so day names agree between server and browser. */
  now: string;
}) {
  const here = `/matches/${match.id}`;
  const section = useRef<HTMLElement>(null);
  // A join or cancel swaps the form for its outcome: move focus there, so keyboard and screen reader
  // users hear the result instead of landing on <body> (critique F2, F6).
  const stateKey = `${state.kind}:${"participation" in state ? state.participation.status : ""}`;
  const shown = useRef(stateKey);
  // Tách cheers once, on the render that follows the API confirming the join (spec "Sân đang chơi"
  // #3); a later visit to a match already joined shows the plain outcome.
  const [lastKey, setLastKey] = useState(stateKey);
  const [cheer, setCheer] = useState(false);
  if (lastKey !== stateKey) {
    setLastKey(stateKey);
    setCheer(stateKey === "joined:JOINED");
  }
  useEffect(() => {
    if (shown.current === stateKey) return;
    shown.current = stateKey;
    // Every outcome marks its first line; the panel heading is the fallback, never <body>.
    (
      section.current?.querySelector<HTMLElement>("[data-outcome-title]") ?? section.current?.querySelector<HTMLElement>("#join-heading")
    )?.focus();
  }, [stateKey]);
  return (
    <section
      ref={section}
      id={JOIN_PANEL_ID}
      aria-labelledby="join-heading"
      className="scroll-mt-6 space-y-4 border-2 border-ink bg-card p-4 sm:p-5"
    >
      <h2 id="join-heading" tabIndex={-1} className="font-display text-[1.5rem] leading-none font-bold text-ink">
        {state.kind === "cancelled_match" ? "Kèo đã bị hủy" : "Tham gia kèo"}
      </h2>
      <PanelBody match={match} state={state} late={late} viewerLevel={viewerLevel} here={here} now={new Date(now)} cheer={cheer} />
    </section>
  );
}

function PanelBody({
  match,
  state,
  late,
  viewerLevel,
  here,
  now,
  cheer,
}: {
  match: PanelMatch;
  state: JoinState;
  late: boolean;
  viewerLevel: number | null;
  here: string;
  now: Date;
  cheer: boolean;
}) {
  switch (state.kind) {
    case "open":
      return <JoinForm match={match} needsApproval={state.needsApproval} previous={state.previous} />;
    case "joined":
      return (
        <>
          {cheer && <Mascot pose="cheer" size={72} animate />}
          <Outcome
            icon={CircleCheck}
            tone="text-court"
            title={state.participation.status === "CHECKED_IN" ? "Bạn đã điểm danh" : "Bạn đã tham gia"}
          >
            <span className="block font-semibold text-ink tabular-nums">
              {formatTimeRange(match.startAt, match.endAt, match.venue.timeZone)},{" "}
              {formatMatchDay(match.startAt, match.venue.timeZone, now)} · {match.venue.name}
            </span>
            {/* Reminders are written only for times still ahead when the player joins: 24 and 2 hours before. */}
            {new Date(match.startAt).getTime() - now.getTime() > 2 * 3_600_000 && "Bạn sẽ có thông báo nhắc trước giờ chơi. "}
            Kèo đã nằm trong <TextLink href="/activity">Hoạt động</TextLink> của bạn.
          </Outcome>
          {match.hostContact && <HostContact contact={match.hostContact} />}
          {state.cancellable && <CancelFlow match={match} participation={state.participation} late={late} withdraw={false} now={now} />}
        </>
      );
    case "requested":
      return (
        <>
          <Mascot pose="wait" size={72} />
          <Outcome icon={Clock} tone="text-ink" title="Đang chờ Host duyệt">
            Bạn chưa có chỗ cho tới khi Host duyệt. {match.hostContact ? "Nhắn hoặc gọi cho Host để hẹn và chốt chỗ. " : ""}Khi được nhận,
            bạn sẽ có thông báo.
          </Outcome>
          {match.hostContact && <HostContact contact={match.hostContact} />}
          {state.cancellable && <CancelFlow match={match} participation={state.participation} late={false} withdraw now={now} />}
        </>
      );
    case "declined":
      return (
        <Outcome
          icon={CircleSlash}
          tone="text-destructive"
          title={state.status === "REJECTED" ? "Host đã từ chối yêu cầu của bạn" : "Host đã mời bạn ra khỏi kèo"}
        >
          {state.reason ? (
            <>
              Lý do Host đưa ra: <span className="[overflow-wrap:anywhere] text-ink">{state.reason}</span>
            </>
          ) : (
            "Host không ghi lý do."
          )}
        </Outcome>
      );
    case "played":
      return (
        <>
          <Outcome icon={CircleCheck} tone="text-ink-muted" title="Kèo đã kết thúc">
            Lượt của bạn: {PARTICIPATION_STATUS[state.status].toLocaleLowerCase("vi")}.
          </Outcome>
          {match.hostContact && <HostContact contact={match.hostContact} />}
        </>
      );
    case "cancelled_match":
      // Shown only to someone who was in it: money already handed over is between them and the Host (MA-AC13).
      return (
        <>
          {state.reason && (
            <Note>
              Lý do Host đưa ra: <span className="[overflow-wrap:anywhere]">{state.reason}</span>
            </Note>
          )}
          {match.hostContact && (
            <>
              <Note>Bạn vẫn liên hệ được với Host đến 7 ngày sau giờ kèo, ví dụ để nhận lại tiền đã đưa.</Note>
              <HostContact contact={match.hostContact} />
            </>
          )}
        </>
      );
    case "closed":
      return <Note>Kèo đã bắt đầu nên không nhận thêm người.</Note>;
    case "full":
      return (
        <Outcome icon={CircleSlash} tone="text-ink" title="Kèo đã đủ người">
          Nếu có người rút, chỗ trống sẽ mở lại.
        </Outcome>
      );
    case "guest":
      return (
        <div className="space-y-4">
          <Note>Đăng nhập để tham gia và theo dõi kèo trong mục Hoạt động.</Note>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href={`/login?next=${encodeURIComponent(here)}`} className={cn(buttonVariants({ variant: "court" }), "max-sm:w-full")}>
              Đăng nhập để tham gia
            </Link>
            <TextLink href="/register">Tạo tài khoản</TextLink>
          </div>
        </div>
      );
    case "incomplete":
      return (
        <div className="space-y-4">
          <Note>Cần hồ sơ người chơi để tham gia: trình độ, khu vực và giờ chơi giúp Host biết bạn là ai. Mất khoảng 2 phút.</Note>
          <Link href={`/onboarding?next=${encodeURIComponent(here)}`} className={cn(buttonVariants({ variant: "court" }), "max-sm:w-full")}>
            Hoàn tất hồ sơ
          </Link>
        </div>
      );
    case "level":
      return (
        <div className="space-y-3">
          <Note>
            Kèo này dành cho trình độ {levelRange(match.minLevel, match.maxLevel)}, còn hồ sơ của bạn ghi{" "}
            {viewerLevel ? levelLabel(viewerLevel) : "trình độ khác"}. Kèo vào ngay chỉ nhận người trong khoảng trình độ này.
          </Note>
          {viewerLevel && (
            <TextLink href={matchesHref({}, { minLevel: viewerLevel, maxLevel: viewerLevel })}>Tìm kèo hợp trình độ của bạn</TextLink>
          )}
        </div>
      );
    case "host":
      return (
        <div className="space-y-3">
          {/* "Quản lý kèo" sits at the top of the page for the Host (F7); here, only who they are. */}
          <Note>Bạn là Host của kèo này.</Note>
          <TextLink href="/activity?view=hosted">Xem các kèo bạn tổ chức</TextLink>
        </div>
      );
  }
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">{children}</p>;
}

/** A state the player is in: an icon and a word, never colour alone (DESIGN.md, Status lines). */
function Outcome({ icon: Icon, tone, title, children }: { icon: LucideIcon; tone: string; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className={cn("mt-0.5 size-6 shrink-0", tone)} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p data-outcome-title tabIndex={-1} className="font-display text-[1.5rem] leading-tight font-bold text-ink">
          {title}
        </p>
        <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">{children}</p>
      </div>
    </div>
  );
}

function JoinForm({
  match,
  needsApproval,
  previous,
}: {
  match: PanelMatch;
  needsApproval: boolean;
  previous: "CANCELLED" | "EXPIRED" | null;
}) {
  // One key per intent: kept across retries of this submit, new once the panel shows another state.
  const { key } = useIdempotencyKey();
  const [state, formAction, pending] = useActionState<FormState, FormData>(joinMatch, null);
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);
  const progressId = useId();
  const mode = needsApproval ? JOIN_MODE.APPROVAL_REQUIRED : JOIN_MODE.INSTANT;
  const label = needsApproval ? "Xin tham gia" : "Tham gia";
  const slots = openSlots(match);

  return (
    <form ref={form} action={formAction} className="space-y-4">
      <input type="hidden" name="matchId" value={match.id} />
      <input type="hidden" name="key" value={key} />
      {previous && (
        <p data-outcome-title tabIndex={-1} className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
          {previous === "CANCELLED" ? "Bạn đã hủy tham gia kèo này." : "Yêu cầu trước của bạn đã hết hạn."} Bạn vẫn có thể tham gia lại khi
          kèo còn chỗ.
        </p>
      )}
      <div className="space-y-1">
        <p className="flex flex-wrap gap-x-2 font-semibold text-ink tabular-nums">
          <span>{feeText(match)}</span>
          <span aria-hidden="true">·</span>
          <span>
            Còn {slots}/{match.capacity} chỗ
          </span>
        </p>
        <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">{mode.description}</p>
      </div>
      {match.feeMinor > 0 && (
        <p className="flex gap-2.5 text-[0.9375rem] leading-relaxed text-pretty text-ink">
          <Wallet className="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" />
          <span>{FEE_NOTE}</span>
        </p>
      )}
      <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
        {needsApproval
          ? "Gửi yêu cầu xong, bạn sẽ thấy liên hệ của Host để hẹn và chốt chỗ."
          : "Tham gia xong, bạn sẽ thấy liên hệ của Host để hẹn."}
      </p>
      {state && !state.ok && (
        <FormAlert ref={alert}>
          <p>{state.message}</p>
        </FormAlert>
      )}
      <Button type="submit" disabled={pending} aria-describedby={pending ? progressId : undefined} className="w-full">
        {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {pending ? (needsApproval ? "Đang gửi yêu cầu…" : "Đang giữ chỗ…") : label}
      </Button>
      <p id={progressId} role="status" className="sr-only">
        {pending ? (needsApproval ? "Đang gửi yêu cầu cho Host." : "Đang giữ chỗ cho bạn.") : ""}
      </p>
    </form>
  );
}

const REASON_OPTIONS = [
  ...CANCEL_REASONS.map((reason) => ({ value: reason, label: reason })),
  { value: OTHER_REASON, label: "Lý do khác" },
];

/**
 * "Hủy tham gia" opens an inline panel, not a modal (shape, F6): the 6-hour rule before anything
 * else, then a reason, then the confirmation. Withdrawing a request has no rule to show: late
 * cancellation counts only for a place that was taken.
 */
function CancelFlow({
  match,
  participation,
  late,
  withdraw,
  now,
}: {
  match: PanelMatch;
  participation: Participation;
  late: boolean;
  withdraw: boolean;
  now: Date;
}) {
  const matchId = match.id;
  // The deadline itself, in the venue's time, so the player does not count back 6 hours (critique F6).
  const deadline = new Date(new Date(match.startAt).getTime() - LATE_CANCEL_HOURS * 3_600_000).toISOString();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLParagraphElement>(null);
  const opened = useRef(false);
  const { key } = useIdempotencyKey();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    cancelParticipation,
    (data): Record<string, string> => {
      const { problem } = cancelReason(String(data.get("reason") ?? ""), String(data.get("reasonText") ?? ""));
      return problem ? { reason: problem } : {};
    },
  );

  useEffect(() => {
    if (open) heading.current?.focus();
    else if (opened.current) toggle.current?.focus();
    opened.current = open;
  }, [open]);

  const verb = withdraw ? "rút" : "hủy";
  if (!open) {
    return (
      <Button ref={toggle} variant="link" size="inline" aria-expanded={false} aria-controls={panelId} onClick={() => setOpen(true)}>
        {withdraw ? "Rút yêu cầu" : "Hủy tham gia"}
      </Button>
    );
  }

  return (
    <div id={panelId} className="space-y-4 border-t-2 border-border pt-4">
      <p ref={heading} tabIndex={-1} className="font-display text-[1.375rem] leading-tight font-bold text-ink">
        {withdraw ? "Rút yêu cầu tham gia?" : "Hủy tham gia kèo này?"}
      </p>
      {!withdraw &&
        (late ? (
          <p className="flex gap-2.5 border-2 border-destructive bg-card p-3 text-[0.9375rem] leading-relaxed text-ink">
            <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
            <span>Kèo bắt đầu trong chưa đầy 6 tiếng. Hủy bây giờ sẽ bị tính là hủy muộn và ảnh hưởng đến độ tin cậy của bạn.</span>
          </p>
        ) : (
          <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
            Hủy trước{" "}
            <span className="font-semibold tabular-nums">
              {formatClock(deadline, match.venue.timeZone)}, {formatMatchDay(deadline, match.venue.timeZone, now)}
            </span>{" "}
            (ít nhất 6 tiếng trước giờ bắt đầu) thì không bị tính là hủy muộn. Chỗ của bạn sẽ được nhường cho người khác.
          </p>
        ))}
      <form
        ref={form}
        action={formAction}
        onSubmit={onSubmit}
        onChange={(event) => {
          const target: EventTarget = event.target;
          if (target instanceof HTMLInputElement && target.name === "reason") setChoice(target.value);
        }}
        className="space-y-4"
        noValidate
      >
        <input type="hidden" name="matchId" value={matchId} />
        <input type="hidden" name="participationId" value={participation.id} />
        <input type="hidden" name="key" value={key} />
        <ChoiceGroup
          legend={withdraw ? "Lý do rút" : "Lý do hủy"}
          name="reason"
          type="radio"
          options={REASON_OPTIONS}
          defaultValue={choice}
          error={errors.reason}
        />
        {choice === OTHER_REASON && <ReasonText error={errors.reason} />}
        {failure && !failure.fieldErrors && (
          <FormAlert ref={alert}>
            <p>{failure.message}</p>
          </FormAlert>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button type="submit" variant="outline" disabled={pending} className="max-sm:w-full">
            {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {pending ? `Đang ${verb}…` : withdraw ? "Xác nhận rút" : "Xác nhận hủy"}
          </Button>
          <Button type="button" variant="link" size="inline" disabled={pending} onClick={() => setOpen(false)}>
            {withdraw ? "Không rút nữa" : "Không hủy nữa"}
          </Button>
        </div>
        <p role="status" className="sr-only">
          {pending ? `Đang ${verb}…` : ""}
        </p>
      </form>
    </div>
  );
}

function ReasonText({ error }: { error?: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[0.9375rem] font-semibold text-ink">
        Lý do của bạn
      </label>
      <textarea
        id={id}
        name="reasonText"
        rows={3}
        maxLength={REASON_MAX}
        aria-invalid={error ? true : undefined}
        className="block w-full min-w-0 border border-input bg-card px-3.5 py-3 text-[0.9375rem] leading-relaxed text-ink aria-[invalid=true]:border-destructive"
      />
    </div>
  );
}

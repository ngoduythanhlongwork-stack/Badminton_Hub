"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useId } from "react";
import { submitReviews } from "@/app/(app)/trust/actions";
import { ChoiceGroup } from "@/components/form/choices";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { PlayerAvatar } from "@/components/players/player-summary";
import { Button } from "@/components/ui/button";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { readReview, REVIEW_TAGS, SCALE, SKILL_FEEDBACK } from "@/lib/trust/review";

/** `level` is the level the player gave themselves, the yardstick of "so với hồ sơ"; null when unreadable. */
export type ReviewTarget = { playerId: string; name: string; level?: string | null; avatar?: string | null; reviewed: boolean };

/*
 * "Đánh giá kèo" (plan F9): a block per player who was there, then two questions about the match,
 * asked once (critique: the players are what the review is for; the match answers are not shown). A player counts as reviewed once their level is judged; anyone left blank is skipped,
 * because a guess about someone you barely played with helps nobody. One request per judged player,
 * each with its own key derived from this form's, so a retry replays rather than fails.
 */
export function ReviewForm({
  matchId,
  hostName,
  targets,
  closes,
}: {
  matchId: string;
  hostName: string;
  targets: ReviewTarget[];
  closes: string;
}) {
  const { key } = useIdempotencyKey();
  const open = targets.filter((target) => !target.reviewed).map((target) => target.playerId);
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    submitReviews,
    (data) => readReview(data, open).errors,
  );
  const playersHeading = useId();

  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="space-y-8">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="key" value={key} />

      <section aria-labelledby={playersHeading} className="space-y-4">
        <div className="space-y-2">
          <h2 id={playersHeading} className="font-display text-[1.5rem] leading-none font-bold text-ink">
            Người chơi cùng kèo
          </h2>
          <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-pretty text-ink">
            {open.length > 1
              ? "So với mức mỗi người tự ghi trên hồ sơ. Nhận xét ít nhất một người; bỏ trống người bạn không chắc."
              : "So với mức người này tự ghi trên hồ sơ."}{" "}
            Nhận xét không hiện trên hồ sơ của họ.
          </p>
          {errors.players && (
            <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-destructive">
              <CircleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
              {errors.players}
            </p>
          )}
        </div>
        <ul className="space-y-3">
          {targets.map((target) => (
            <li key={target.playerId}>
              {target.reviewed ? (
                <Reviewed target={target} />
              ) : (
                <PlayerQuestions target={target} error={errors[`skill-${target.playerId}`]} />
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="about-match" className="space-y-5 border-t border-border pt-6">
        <h2 id="about-match" className="font-display text-[1.5rem] leading-none font-bold text-ink">
          Về kèo
        </h2>
        <p className="-mt-2 text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">Hai câu này không hiện công khai.</p>
        <ChoiceGroup
          legend="Kèo hôm đó thế nào?"
          name="matchQuality"
          type="radio"
          options={SCALE}
          defaultValue={null}
          error={errors.matchQuality}
          columns={3}
        />
        <ChoiceGroup
          legend="Host tổ chức thế nào?"
          name="hostRating"
          type="radio"
          options={SCALE}
          defaultValue={null}
          hint={`Host: ${hostName}. Sân, giờ giấc, cách chia cặp.`}
          error={errors.hostRating}
          columns={3}
        />
      </section>

      {failure && !failure.fieldErrors && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      <div className="space-y-2">
        <p className="text-sm text-ink-muted">Mỗi người chỉ được đánh giá một lần. Đánh giá mở đến {closes}.</p>
        <Button type="submit" disabled={pending} className="max-sm:w-full sm:min-w-48">
          {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {pending ? "Đang gửi…" : "Gửi đánh giá"}
        </Button>
      </div>
      <p role="status" className="sr-only">
        {pending ? "Đang gửi đánh giá." : ""}
      </p>
    </form>
  );
}

function PlayerQuestions({ target, error }: { target: ReviewTarget; error?: string }) {
  return (
    <fieldset className="min-w-0 space-y-4 border border-border bg-card p-4">
      <legend className="sr-only">{target.name}</legend>
      {/* The legend is for screen readers; this is the same name with its face. */}
      <div aria-hidden="true" className="flex items-center gap-3">
        <PlayerAvatar name={target.name} avatar={target.avatar} size="sm" />
        <div className="min-w-0">
          <p className="font-semibold [overflow-wrap:anywhere] text-ink">{target.name}</p>
          {target.level && <p className="text-sm text-ink-muted">Hồ sơ: {target.level} · tự đánh giá</p>}
        </div>
      </div>
      <ChoiceGroup
        legend={target.level ? `Trình độ so với hồ sơ (${target.level})` : "Trình độ so với hồ sơ"}
        name={`skill-${target.playerId}`}
        type="radio"
        options={SKILL_FEEDBACK}
        defaultValue={null}
        error={error}
        columns={3}
      />
      <ChoiceGroup
        legend="Điều bạn thấy (không bắt buộc)"
        name={`tags-${target.playerId}`}
        type="checkbox"
        options={REVIEW_TAGS}
        defaultValue={null}
        columns={3}
      />
    </fieldset>
  );
}

/** Someone already reviewed: no questions, only that it is done (the API keeps one review per pair). */
export function Reviewed({ target }: { target: ReviewTarget }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card p-4">
      <p id={id} className="flex min-w-0 items-center gap-3 font-semibold [overflow-wrap:anywhere] text-ink">
        <PlayerAvatar name={target.name} avatar={target.avatar} size="sm" />
        {target.name}
      </p>
      <p className="inline-flex items-center gap-1.5 text-[0.9375rem] font-semibold text-court-deep">
        <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
        Đã đánh giá
      </p>
    </div>
  );
}

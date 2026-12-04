"use client";

import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { completeOnboarding, saveOnboardingStep } from "@/app/(app)/onboarding/actions";
import { FormAlert } from "@/components/form/form-message";
import { TextLink } from "@/components/form/text-link";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { AboutFields, LevelFields, PlayFields } from "@/components/players/profile-fields";
import { Button, buttonVariants } from "@/components/ui/button";
import { EXPERIENCES, FORMATS, GENDERS, labelOf, labelsOf, PLAY_STYLES, SKILL_LEVELS, USUAL_PERIODS } from "@/lib/players/labels";
import { onboardingUrl, readStep, STEPS, type OwnerProfile, type StepNumber } from "@/lib/players/profile";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/app/page-title";

type FlowProps = { step: StepNumber; profile: OwnerProfile; areas: string[]; next: string | null };

/*
 * First-run profile (PL-01): four short steps, each saved as a draft when the player continues.
 * The progress line is the one piece of structure; each step asks one group of questions.
 */
export function OnboardingFlow({ step, profile, areas, next }: FlowProps) {
  const current = STEPS[step - 1];
  const heading = useRef<HTMLHeadingElement>(null);
  const firstStep = useRef(step);
  // Moving between steps keeps the page: put keyboard and screen reader users at the new step's title.
  useEffect(() => {
    if (step !== firstStep.current) heading.current?.focus();
  }, [step]);
  return (
    <div className="max-w-[40rem]">
      <PageTitle className="text-balance">Tạo hồ sơ người chơi</PageTitle>
      {/* Said once: on later steps the questions start higher, which matters on a phone. */}
      {step === 1 && (
        <p className="mt-3 text-base leading-relaxed text-pretty text-ink-muted">
          Hồ sơ giúp gợi ý kèo hợp trình độ, giờ chơi và khu vực của bạn. Phần đã điền được lưu sau mỗi bước, nên bạn có thể dừng lúc nào.
        </p>
      )}
      <StepProgress step={step} />
      <h2 ref={heading} tabIndex={-1} className="mt-8 font-display text-[1.875rem] leading-none font-bold text-ink outline-none">
        {current.title}
      </h2>
      {/* Keyed by step so each step starts with its own saved answers and no errors left from the last one. */}
      {step === 4 ? (
        <Review profile={profile} next={next} />
      ) : (
        <StepForm key={step} step={step} profile={profile} areas={areas} next={next} />
      )}
      <p className="mt-10 text-[0.9375rem] text-ink-muted">
        {step === 4 ? "Chưa muốn hoàn tất?" : "Chưa muốn điền hết?"} <TextLink href={next ?? "/matches"}>Để sau</TextLink>. Bạn vẫn xem được
        kèo; cần hồ sơ khi tham gia hoặc tổ chức kèo.
      </p>
    </div>
  );
}

/** Four equal segments like court lines: done and current are painted court green. */
function StepProgress({ step }: { step: StepNumber }) {
  return (
    <div className="mt-8">
      <p className="text-sm font-semibold text-ink" aria-live="polite">
        Bước {step} trên {STEPS.length}: {STEPS[step - 1].title}
      </p>
      <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Các bước tạo hồ sơ">
        {STEPS.map((item) => (
          <li key={item.step} aria-current={item.step === step ? "step" : undefined}>
            <span className={cn("block h-[3px]", item.step <= step ? "bg-court" : "bg-border")} aria-hidden="true" />
            <span
              className={cn("mt-2 block truncate text-sm max-sm:sr-only", item.step === step ? "font-semibold text-ink" : "text-ink-muted")}
            >
              {item.title}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Actions({ step, next, children }: { step: StepNumber; next: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
      {step > 1 ? (
        <Link href={onboardingUrl((step - 1) as StepNumber, next)} className={buttonVariants({ variant: "outline" })}>
          <ArrowLeft aria-hidden="true" />
          Quay lại
        </Link>
      ) : (
        <span className="max-sm:hidden" />
      )}
      {children}
    </div>
  );
}

function StepForm({ step, profile, areas, next }: FlowProps) {
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    saveOnboardingStep,
    (data) => readStep(step, data, new Date()).errors,
  );
  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="mt-6 space-y-7">
      <input type="hidden" name="step" value={step} />
      {next && <input type="hidden" name="next" value={next} />}
      {failure && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      {step === 1 && <AboutFields profile={profile} errors={errors} />}
      {step === 2 && <LevelFields profile={profile} errors={errors} />}
      {step === 3 && <PlayFields profile={profile} errors={errors} areas={areas} />}
      <Actions step={step} next={next}>
        <Button type="submit" disabled={pending} className="sm:min-w-48">
          {pending ? "Đang lưu…" : "Lưu và tiếp tục"}
        </Button>
      </Actions>
    </form>
  );
}

function Review({ profile, next }: { profile: OwnerProfile; next: string | null }) {
  const { failure, pending, form, alert, onSubmit, formAction } = useCheckedAction(completeOnboarding, () => ({}));
  const sections: { step: StepNumber; rows: [string, string | null][] }[] = [
    {
      step: 1,
      rows: [
        ["Tên hiển thị", profile.displayName],
        ["Ngày sinh", formatDate(profile.dateOfBirth)],
        ["Giới tính", labelOf(GENDERS, profile.gender) ?? "Chưa chọn"],
      ],
    },
    {
      step: 2,
      rows: [
        ["Đã chơi", labelOf(EXPERIENCES, profile.experience)],
        ["Trình độ", labelOf(SKILL_LEVELS, profile.skillLevel)],
      ],
    },
    {
      step: 3,
      rows: [
        ["Thể thức", labelsOf(FORMATS, profile.preferredFormats)],
        ["Kiểu chơi", labelsOf(PLAY_STYLES, profile.playStyles)],
        ["Buổi chơi", labelsOf(USUAL_PERIODS, profile.usualPeriods)],
        ["Khu vực", profile.regularArea],
      ],
    },
  ];
  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} className="mt-6 space-y-7">
      {next && <input type="hidden" name="next" value={next} />}
      {failure && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      <div className="border border-border bg-card">
        {sections.map((section) => (
          <section
            key={section.step}
            aria-labelledby={`review-${section.step}`}
            className="border-b border-border p-4 last:border-b-0 sm:p-5"
          >
            <div className="flex items-baseline justify-between gap-4">
              <h3 id={`review-${section.step}`} className="text-[0.9375rem] font-semibold text-ink">
                {STEPS[section.step - 1].title}
              </h3>
              <Link
                href={onboardingUrl(section.step, next)}
                className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-court underline underline-offset-4 hover:text-court-deep"
              >
                <Pencil className="size-4" aria-hidden="true" />
                Sửa<span className="sr-only"> phần {STEPS[section.step - 1].title}</span>
              </Link>
            </div>
            <dl className="mt-2 grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-x-4 gap-y-2 text-[0.9375rem]">
              {section.rows.map(([term, value]) => (
                <div key={term} className="contents">
                  <dt className="text-ink-muted">{term}</dt>
                  <dd className="font-medium [overflow-wrap:anywhere] text-ink">{value || "Chưa điền"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="text-[0.9375rem] leading-relaxed text-ink-muted">
        Sau khi hoàn tất, ngày sinh không đổi được nữa; các phần khác bạn sửa được trong trang Hồ sơ.
      </p>
      <Actions step={4} next={next}>
        <Button type="submit" disabled={pending} className="sm:min-w-48">
          {pending ? "Đang hoàn tất…" : "Hoàn tất hồ sơ"}
        </Button>
      </Actions>
    </form>
  );
}

/** "1995-08-15" → "15/08/1995": a calendar date, so no time zone is involved. */
function formatDate(value: string | null): string | null {
  if (!value) return null;
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { updateProfile } from "@/app/(app)/profile/actions";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { Button, buttonVariants } from "@/components/ui/button";
import { readProfileEdit, type OwnerProfile } from "@/lib/players/profile";
import { AboutFields, LevelFields, PlayFields } from "./profile-fields";
import { ShowcaseFields } from "./showcase-fields";

function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-6 border-t border-border pt-8 first-of-type:border-t-0 first-of-type:pt-0">
      <h2 id={id} className="font-display text-[1.875rem] leading-none font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Every profile answer on one page (PL-02). The date of birth is shown, not asked: it is fixed after onboarding (D-10). */
export function ProfileEditForm({ profile, areas, dateOfBirth }: { profile: OwnerProfile; areas: string[]; dateOfBirth: string }) {
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    updateProfile,
    (data) => readProfileEdit(data, new Date()).errors,
  );
  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="space-y-8">
      {failure && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      <Group id="about-heading" title="Về bạn">
        <AboutFields profile={profile} errors={errors} lockedDateOfBirth={dateOfBirth} />
      </Group>
      <Group id="level-heading" title="Trình độ">
        <LevelFields profile={profile} errors={errors} />
      </Group>
      <Group id="play-heading" title="Cách bạn chơi">
        <PlayFields profile={profile} errors={errors} areas={areas} />
      </Group>
      <Group id="showcase-heading" title="Trên hồ sơ công khai">
        <ShowcaseFields profile={profile} />
      </Group>
      <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-between">
        <Link href="/profile" className={buttonVariants({ variant: "outline" })}>
          Hủy
        </Link>
        <Button type="submit" disabled={pending} className="sm:min-w-48">
          {pending ? "Đang lưu…" : "Lưu hồ sơ"}
        </Button>
      </div>
    </form>
  );
}

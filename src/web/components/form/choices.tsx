import { CircleAlert } from "lucide-react";
import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Option } from "@/lib/players/labels";
import { cn } from "@/lib/utils";

function describedBy(...ids: (string | false | null | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

function FieldNote({ id, error, hint }: { id: string; error?: string | null; hint?: string }) {
  if (error) {
    return (
      <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-destructive">
        <CircleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
        {error}
      </p>
    );
  }
  return hint ? (
    <p id={`${id}-hint`} className="text-sm text-ink-muted">
      {hint}
    </p>
  ) : null;
}

/*
 * A question with a fixed set of answers: native radios or checkboxes inside square tiles on white
 * (floor stickers), each tile the whole tap target (≥48px). The chosen tile takes a 2px court edge
 * (border plus an inset outline), so nothing shifts. A missed question is said once under the
 * legend; the tiles stay neutral so the page does not turn red. Hint and error are tied to the group.
 */
export function ChoiceGroup<T extends string>({
  legend,
  name,
  type,
  options,
  defaultValue,
  hint,
  error,
  columns = 1,
}: {
  legend: string;
  name: string;
  type: "radio" | "checkbox";
  options: Option<T>[];
  defaultValue: readonly string[] | string | null | undefined;
  hint?: string;
  error?: string | null;
  columns?: 1 | 2 | 3;
}) {
  const id = useId();
  const chosen = new Set(typeof defaultValue === "string" ? [defaultValue] : (defaultValue ?? []));
  return (
    <fieldset aria-describedby={describedBy(hint && !error && `${id}-hint`, error && `${id}-error`)} className="min-w-0 space-y-3">
      <legend className="mb-1 text-[0.9375rem] leading-snug font-semibold text-ink">{legend}</legend>
      {/* Hint and error sit under the question, before the answers, so a long list cannot push them out of sight. */}
      <FieldNote id={id} error={error} hint={hint} />
      <div className={cn("grid gap-2", columns === 2 && "sm:grid-cols-2", columns === 3 && "grid-cols-1 min-[30rem]:grid-cols-3")}>
        {/* Ids come from the position: values may be free text with spaces (reason presets), which break id lists. */}
        {options.map((option, index) => (
          <label
            key={option.value}
            className={cn(
              "flex min-h-12 cursor-pointer items-start gap-3 border bg-card px-3.5 py-3 text-ink transition-colors",
              "border-input hover:border-ink-muted has-[:checked]:border-court has-[:checked]:outline-1 has-[:checked]:-outline-offset-2 has-[:checked]:outline-court",
            )}
          >
            {/* The name is the label alone; the description is read after it, not as part of the name. */}
            <input
              type={type}
              name={name}
              value={option.value}
              defaultChecked={chosen.has(option.value)}
              aria-invalid={error ? true : undefined}
              aria-labelledby={`${id}-${index}`}
              aria-describedby={option.description ? `${id}-${index}-description` : undefined}
              className="mt-0.5 size-5 shrink-0 accent-court"
            />
            <span className="min-w-0">
              <span id={`${id}-${index}`} className="block leading-snug font-semibold">
                {option.label}
              </span>
              {option.description && (
                <span id={`${id}-${index}-description`} className="mt-0.5 block text-sm leading-snug text-ink-muted">
                  {option.description}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Date of birth as three number boxes (day, month, year): faster than a calendar picker scrolled
 * back decades on a phone, and unambiguous about the order Vietnamese readers expect.
 */
export function DateOfBirthField({
  defaultValue,
  hint,
  error,
}: {
  defaultValue: { day: string; month: string; year: string };
  hint?: string;
  error?: string | null;
}) {
  const id = useId();
  const parts = [
    { key: "day", name: "dobDay", label: "Ngày", autoComplete: "bday-day", maxLength: 2, width: "w-[4.5rem]" },
    { key: "month", name: "dobMonth", label: "Tháng", autoComplete: "bday-month", maxLength: 2, width: "w-[4.5rem]" },
    { key: "year", name: "dobYear", label: "Năm", autoComplete: "bday-year", maxLength: 4, width: "w-[6rem]" },
  ] as const;
  return (
    <fieldset aria-describedby={describedBy(hint && !error && `${id}-hint`, error && `${id}-error`)} className="min-w-0 space-y-3">
      <legend className="mb-1 text-[0.9375rem] leading-snug font-semibold text-ink">Ngày sinh</legend>
      <FieldNote id={id} error={error} hint={hint} />
      <div className="flex flex-wrap gap-3">
        {parts.map((part) => (
          <div key={part.key} className="space-y-1.5">
            <Label htmlFor={`${id}-${part.key}`} className="font-medium text-ink-muted">
              {part.label}
            </Label>
            <Input
              id={`${id}-${part.key}`}
              name={part.name}
              inputMode="numeric"
              autoComplete={part.autoComplete}
              maxLength={part.maxLength}
              defaultValue={defaultValue[part.key]}
              aria-invalid={error ? true : undefined}
              className={cn(part.width, "text-center tabular-nums")}
            />
          </div>
        ))}
      </div>
    </fieldset>
  );
}

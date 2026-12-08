"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  hint?: string;
  error?: string | null;
};

function describedBy(...ids: (string | false | null | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

/** Label above, hint and error below, all tied to the input for screen readers. */
export function TextField({ label, hint, error, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint && !error && `${id}-hint`, error && `${id}-error`)}
        {...input}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

const CONTROL =
  "w-full min-w-0 rounded-md border border-input bg-card px-3.5 text-base text-ink caret-court transition-colors placeholder:text-ink-muted hover:border-ink-muted aria-invalid:border-2 aria-invalid:border-destructive";

/** Several lines of the player's own words (descriptions, rules, reasons); grows by rows, never sideways. */
export function TextAreaField({
  label,
  hint,
  error,
  rows = 4,
  ...textarea
}: Omit<ComponentProps<"textarea">, "id"> & { label: string; hint?: string; error?: string | null }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint && !error && `${id}-hint`, error && `${id}-error`)}
        className={`${CONTROL} block py-3 leading-relaxed`}
        {...textarea}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** A native select: the phone's own picker, which beats any custom list for a handful of fixed choices. */
export function SelectField({
  label,
  hint,
  error,
  options,
  ...select
}: Omit<ComponentProps<"select">, "id"> & {
  label: string;
  hint?: string;
  error?: string | null;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint && !error && `${id}-hint`, error && `${id}-error`)}
        className={`${CONTROL} h-12 accent-court`}
        {...select}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** A password input with a show/hide toggle; the toggle keeps the typed value and the caret. */
export function PasswordField({ label, hint, error, ...input }: FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          className="pr-14"
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(hint && !error && `${id}-hint`, error && `${id}-error`)}
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-muted transition-colors hover:text-ink focus-visible:outline-offset-[-5px]"
        >
          {visible ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** The form's one primary action. While the action runs it is disabled and says so. */
export function SubmitButton({ children, pending: pendingLabel, variant = "primary" }: {
  children: string;
  pending: string;
  variant?: "primary" | "court" | "outline";
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending} aria-disabled={pending} className="w-full">
      {pending ? pendingLabel : children}
    </Button>
  );
}

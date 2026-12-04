import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

/*
 * Themed to DESIGN.md: form controls take the 6px radius token; 48px tall to match buttons;
 * 16px text so mobile browsers do not zoom on focus; the border meets 3:1 against white
 * (WCAG 1.4.11). Focus uses the global outline; an invalid field turns its border red.
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-md border border-input bg-card px-3.5 text-base text-ink caret-court transition-colors placeholder:text-ink-muted hover:border-ink-muted disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 aria-invalid:border-2 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }

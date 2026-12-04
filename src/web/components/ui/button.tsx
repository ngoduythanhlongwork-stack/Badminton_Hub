import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/*
 * Themed to DESIGN.md "Buttons": a painted marking you can press. Square, 48px, condensed label.
 * Focus uses the global 3px outline (ink on floor, shuttle on court), so no ring classes here.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 font-display font-bold whitespace-nowrap transition-[background-color,border-color,transform] duration-150 select-none active:not-disabled:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        /** Shuttle yellow: the one primary action in a view region. */
        primary: "bg-shuttle text-shuttle-ink hover:not-disabled:bg-shuttle-hover",
        /** Court green: a strong action on the floor that is not the primary one. */
        court: "bg-court text-court-ink hover:not-disabled:bg-court-deep",
        /** On the court: transparent with a white rule. */
        "outline-court": "border-2 border-line text-court-ink hover:not-disabled:bg-court-ink/12",
        /** On the floor: transparent with an ink rule, for secondary actions. */
        outline: "border-2 border-ink text-ink hover:not-disabled:bg-ink/6",
        /** Inline text action in reading type (Be Vietnam Pro), underlined. */
        link: "font-sans font-semibold text-court underline underline-offset-4 hover:not-disabled:text-court-deep",
      },
      size: {
        default: "h-12 px-5 text-xl",
        sm: "h-10 px-4 text-lg",
        inline: "h-auto p-0 text-[0.9375rem]",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "primary",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

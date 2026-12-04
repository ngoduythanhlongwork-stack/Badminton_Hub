"use client"

import * as React from "react"
import { cn } from "cn"

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn("block text-[0.9375rem] leading-snug font-semibold text-ink select-none", className)}
      {...props}
    />
  )
}

export { Label }

import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full rounded-control border border-field-border bg-field px-3 py-2 text-base shadow-[inset_0_1px_1px_oklch(0.35_0.03_60/0.04)] transition-[color,background-color,border-color,box-shadow] duration-(--motion-duration-base) ease-(--motion-ease-standard) outline-none placeholder:text-muted-foreground hover:border-(--field-border-hover) focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 focus-visible:hover:border-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 aria-invalid:hover:border-destructive md:text-sm dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }

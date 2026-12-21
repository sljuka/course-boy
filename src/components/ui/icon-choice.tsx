import * as React from "react"

import { cn } from "@/lib/utils"

// A grid of icons to pick one from (SLJ-259: a timeline event's icon), each a
// square button that shows when it's the chosen one (`aria-pressed`).
function IconChoiceGrid({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="icon-choice-grid" className={cn("grid grid-cols-8 gap-1", className)} {...props} />
}

function IconChoice({ className, type = "button", ...props }: React.ComponentProps<"button">) {
  return (
    <button
      data-slot="icon-choice"
      type={type}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-md text-foreground/80 outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-primary aria-pressed:text-primary-foreground [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

export { IconChoice, IconChoiceGrid }

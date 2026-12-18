import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// An explorer item's title, colored by what changed since the course's newest
// version, the way code editors color modified files (SLJ-157). `changed`:
// the item itself was edited or added; `inside`: only something within it (a
// section's documents or tests), so a fainter mix of the same yellow.
// `hint` says it in words: a tooltip on hover, and for screen readers.
const explorerItemTitleVariants = cva("truncate", {
  variants: {
    change: {
      none: "",
      changed: "text-warning",
      inside: "text-[color-mix(in_oklch,var(--warning)_45%,var(--foreground))]",
    },
  },
  defaultVariants: { change: "none" },
})

function ExplorerItemTitle({
  change,
  children,
  className,
  hint,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof explorerItemTitleVariants> & { hint?: string }) {
  // The hint beside the title, not in it, so the title's text stays only the
  // title (what's found by it, e.g. in tests).
  return (
    <>
      <span
        data-change={change ?? "none"}
        data-slot="explorer-item-title"
        className={cn(explorerItemTitleVariants({ change }), className)}
        title={hint}
        {...props}
      >
        {children}
      </span>
      {hint && <span className="sr-only">{hint}</span>}
    </>
  )
}

export { ExplorerItemTitle }

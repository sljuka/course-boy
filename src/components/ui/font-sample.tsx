import type * as React from "react"

import { cn } from "@/lib/utils"

// A line of text shown in a given font, large enough to judge it by: a
// course's own font in its settings (SLJ-258).
function FontSample({
  className,
  fontFamily,
  style,
  ...props
}: React.ComponentProps<"p"> & { fontFamily: string }) {
  return (
    <p
      data-slot="font-sample"
      className={cn("rounded-md border bg-muted/40 px-3 py-2 text-2xl/snug text-foreground", className)}
      style={{ ...style, fontFamily }}
      {...props}
    />
  )
}

export { FontSample }

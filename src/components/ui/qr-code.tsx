import * as React from "react"
import { useMemo } from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { encode } from "uqr"

import { cn } from "@/lib/utils"

// A QR code, drawn as one SVG path from uqr's grid (no generated markup). It's
// always black on white in a white tile, whatever the theme: phone cameras
// read dark squares on a light ground, and a dark-mode QR code often fails.
// The tile is the quiet zone scanners need around the code.
const qrCodeVariants = cva("block shrink-0 rounded-xl bg-white p-2 text-black ring-1 ring-foreground/10", {
  variants: {
    size: {
      // Beside a Share dialog's fields.
      default: "size-40",
      // Shown large, to scan from across a classroom (a projector).
      lg: "aspect-square w-full p-4",
    },
  },
  defaultVariants: { size: "default" },
})

// Error correction "M" (15%): still reads on a projector with a glare spot or
// a crease in a printout, without making the squares too small.
function qrPath(value: string): { path: string; size: number } {
  const { data, size } = encode(value, { ecc: "M", border: 0 })
  let path = ""
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`
    })
  })
  return { path, size }
}

function QrCode({
  className,
  label,
  size,
  value,
  ...props
}: Omit<React.ComponentProps<"svg">, "viewBox" | "children"> &
  VariantProps<typeof qrCodeVariants> & {
    // What the code is, for screen readers ("QR code for the link").
    label: string
    value: string
  }) {
  const { path, size: modules } = useMemo(() => qrPath(value), [value])
  return (
    <svg
      aria-label={label}
      className={cn(qrCodeVariants({ size }), className)}
      data-slot="qr-code"
      role="img"
      shapeRendering="crispEdges"
      viewBox={`0 0 ${modules} ${modules}`}
      {...props}
    >
      <path d={path} fill="currentColor" />
    </svg>
  )
}

export { QrCode }

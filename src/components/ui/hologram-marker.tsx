import * as React from "react"

import { cn } from "@/lib/utils"

// A faint see-through box (a cube's six faces) round something small that
// can be pointed at (the space scene's far planets and moons, the
// landing-scene prototype), in the hologram's colours (TooltipContent's
// `hologram` variant). Placed, sized and turned by whoever shows it: its
// width and height, and `--marker-depth` (half its size, how far each face
// stands out from its middle); in perspective, its transform should start
// with one. Hidden until `data-shown`, and bright while `data-close` (the
// cursor is close) or `data-active` (its card is open). Never takes the
// pointer.
//
// (No opacity on the box itself: it would flatten its faces into one.)
const FACES = [
  "rotateY(0deg)",
  "rotateY(90deg)",
  "rotateY(180deg)",
  "rotateY(-90deg)",
  "rotateX(90deg)",
  "rotateX(-90deg)",
]

function HologramMarker({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="hologram-marker"
      className={cn("group pointer-events-none absolute top-0 left-0 transform-3d", className)}
      {...props}
    >
      {FACES.map((face) => (
        <div
          className="absolute inset-0 rounded-[1px] border border-[rgba(120,240,255,0.55)] opacity-0 shadow-[0_0_3px_rgba(94,232,255,0.25)] transition-[opacity,border-color,box-shadow,background-color] duration-200 group-data-shown:opacity-45 group-data-shown:group-data-active:border-[rgba(120,240,255,0.95)] group-data-shown:group-data-active:bg-[rgba(40,170,230,0.07)] group-data-shown:group-data-active:opacity-100 group-data-shown:group-data-active:shadow-[0_0_8px_rgba(94,232,255,0.6)] group-data-shown:group-data-close:border-[rgba(120,240,255,0.95)] group-data-shown:group-data-close:bg-[rgba(40,170,230,0.07)] group-data-shown:group-data-close:opacity-100 group-data-shown:group-data-close:shadow-[0_0_8px_rgba(94,232,255,0.6)]"
          key={face}
          style={{ transform: `${face} translateZ(var(--marker-depth))` }}
        />
      ))}
    </div>
  )
}

export { HologramMarker }

import * as React from "react"

import { cn } from "@/lib/utils"

// What goes in a hologram tooltip that's a small card rather than one line
// (the space scene's hover card, the landing-scene prototype): a title,
// label/value facts and a sentence, in the hologram's glowing text
// (TooltipContent's `hologram` variant gives the colours). Small text, so
// more fits; a fact's label may take two lines, after its icon.
function HologramCard({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="hologram-card" className={cn("flex flex-col gap-1.5 py-0.5 text-[11px]", className)} {...props} />
}

function HologramTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="hologram-title" className={cn("text-xs font-semibold", className)} {...props} />
}

function HologramFacts({ className, ...props }: React.ComponentProps<"dl">) {
  return (
    <dl
      data-slot="hologram-facts"
      className={cn("grid grid-cols-[minmax(0,7.5rem)_1fr] gap-x-3 gap-y-1", className)}
      {...props}
    />
  )
}

function HologramFact({
  children,
  icon: Icon,
  label,
}: {
  children: React.ReactNode
  icon?: React.ComponentType<{ "aria-hidden"?: boolean; className?: string }>
  label: React.ReactNode
}) {
  return (
    <>
      <dt data-slot="hologram-fact-label" className="flex items-start gap-1.5 leading-tight font-normal opacity-75">
        {Icon && <Icon aria-hidden className="mt-px size-3 shrink-0" />}
        <span>{label}</span>
      </dt>
      <dd data-slot="hologram-fact-value" className="leading-tight">
        {children}
      </dd>
    </>
  )
}

function HologramText({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="hologram-text" className={cn("leading-snug font-normal", className)} {...props} />
}

export { HologramCard, HologramFact, HologramFacts, HologramText, HologramTitle }

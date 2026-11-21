import * as React from "react";

import { cn } from "@/lib/utils";

// The intro screens' content (the profile picker and onboarding), anchored on
// the left over the classroom scene instead of in a card, so the whole scene
// shows. No surface of its own: a fade from the page's background, strongest
// behind the text and gone by the middle of the window, keeps the text
// readable over whatever moves behind it. The fade fills the height of the
// nearest positioned parent (the intro's area), so the parent must be
// `relative` and the panel itself must not be.
function IntroPanel({ className, children, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="intro-panel" className={cn("flex min-h-0 w-full max-w-xl flex-col", className)} {...props}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[min(100%,60rem)] bg-gradient-to-r from-background via-background/80 to-transparent print:hidden"
      />
      <div className="relative flex flex-col gap-3">{children}</div>
    </div>
  );
}

export { IntroPanel };

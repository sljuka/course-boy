import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, useLayoutEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";

import { INTRO_IS_SPACE, setIntroShowing } from "@/components/intro-scene";
import { SpaceBackground } from "@/components/landing/space-background";
import { TooltipProvider } from "@/components/ui/tooltip";
import { queryClient } from "@/lib/query-client";

// How long the scene waits, once no intro screen shows it, before it stops
// for good (milliseconds): long enough for the next screen to take it.
const RELEASE_AFTER = 2000;

// The intro screens' scene (IntroScreen in onboarding-layout.tsx: the
// launcher, the publishing identity's password, onboarding) runs in a React
// root of its own, outside the app's, and each intro screen takes it in where
// it goes (IntroBackdrop). Opening a profile from the launcher rebuilds most
// of the app around it (useOpenProfile in profiles-queries.ts), and the scene
// goes on through that, never starting over. It shares the app's query
// client, so Reduce motion is the same in both.
let backdrop: { element: HTMLDivElement; root: Root } | undefined;
let release: number | undefined;

function takeBackdrop(): HTMLDivElement {
  window.clearTimeout(release);
  if (!backdrop) {
    const element = document.createElement("div");
    element.setAttribute("data-slot", "intro-backdrop");
    // Fills the slot it's put in, like the scene's own wrapper.
    element.style.position = "absolute";
    element.style.inset = "0";
    const root = createRoot(element);
    root.render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <SpaceBackground />
          </TooltipProvider>
        </QueryClientProvider>
      </StrictMode>,
    );
    backdrop = { element, root };
  }
  return backdrop.element;
}

function releaseBackdrop() {
  window.clearTimeout(release);
  release = window.setTimeout(() => {
    backdrop?.root.unmount();
    backdrop?.element.remove();
    backdrop = undefined;
  }, RELEASE_AFTER);
}

// Where an intro screen shows the scene: it fills the nearest positioned
// parent. Without the space scene's files, nothing.
export function IntroBackdrop() {
  return INTRO_IS_SPACE ? <SceneSlot /> : null;
}

function SceneSlot() {
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    slot.current?.appendChild(takeBackdrop());
    setIntroShowing(1);
    return () => {
      setIntroShowing(-1);
      releaseBackdrop();
    };
  }, []);
  return <div className="absolute inset-0" ref={slot} />;
}

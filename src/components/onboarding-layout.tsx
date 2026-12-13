import { Pause, Play, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { Outlet } from "react-router-dom";

import { IntroBackdrop } from "@/components/intro-backdrop";
import { INTRO_IS_DARK, INTRO_IS_SPACE } from "@/components/intro-scene";
import { Button } from "@/components/ui/button";
import { IntroPanel } from "@/components/ui/intro-panel";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useProfilesStateQuery } from "@/lib/profiles-queries";
import { useReduceMotion } from "@/lib/reduced-motion";
import { cn } from "@/lib/utils";

// Onboarding sits directly on the app frame (no page panel, toolbar or status
// bar), over the space scene (the landing-scene prototype, where its local
// files are), which fills the window: its
// content is anchored on the left with no card around it, so the whole scene
// shows (IntroPanel). Scrolls itself if the window is too short. Inside a
// profile it offers Switch profile below the content (SLJ-57): onboarding has
// no sidebar, whose menu is where it lives otherwise. The launcher (which uses
// this layout too) has nothing to switch from. The publishing identity's
// password, asked when a profile opens (publisher-password-gate.tsx), is
// shown the same way (IntroScreen), so picking a profile goes straight on to
// it over the same scene, which goes on without starting over
// (intro-backdrop.tsx).
//
// Over the space scene they're always in the dark theme (INTRO_IS_DARK in
// intro-scene.ts): space is dark, and a light theme's fade would wash it
// out.
//
// A button in the corner stops or plays the scene's animation: Reduce
// motion, the same as Settings → Interface (src/lib/reduced-motion.ts). No
// scene, no button.

export const OnboardingLayout = () => (
  <IntroScreen>
    <Outlet />
  </IntroScreen>
);

export function IntroScreen({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { data: profilesState } = useProfilesStateQuery();

  return (
    // In the dark theme over space (INTRO_IS_DARK), whatever the app's.
    <main
      className={cn(
        "relative flex min-h-0 flex-1 items-center overflow-y-auto px-6 py-8 sm:px-12",
        INTRO_IS_DARK && "dark text-foreground",
      )}
    >
      <IntroBackdrop />
      <IntroPanel>
        {children}
        {profilesState?.active && (
          <Button
            className="self-start"
            data-testid="onboarding-switch-profile"
            onClick={() => void window.profiles.switchProfile()}
            size="sm"
            variant="secondary"
          >
            <Users aria-hidden="true" />
            {t("menu.switchProfile")}
          </Button>
        )}
      </IntroPanel>
      {INTRO_IS_SPACE && <MotionToggle />}
    </main>
  );
}

function MotionToggle() {
  const { t } = useTranslation();
  const { reduce, setReduce } = useReduceMotion();
  const label = reduce ? t("introScene.startMotion") : t("introScene.stopMotion");

  return (
    <div className="absolute top-3 right-3">
      <Tooltip>
        <TooltipTrigger render={<span className="inline-flex" />}>
          <Button
            aria-label={label}
            aria-pressed={reduce}
            data-testid="intro-motion-toggle"
            onClick={() => setReduce(!reduce)}
            shape="circle"
            size="icon-sm"
            variant="secondary"
          >
            {reduce ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </div>
  );
}

import { Pause, Play, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";

import { ClassroomBackground } from "@/components/classroom/classroom-background";
import { SpaceBackground } from "@/components/landing/space-background";
import { hasSpaceScene } from "@/components/landing/space-files";
import { Button } from "@/components/ui/button";
import { IntroPanel } from "@/components/ui/intro-panel";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useProfilesStateQuery } from "@/lib/profiles-queries";
import { useReduceMotion } from "@/lib/reduced-motion";

// Onboarding sits directly on the app frame (no page panel, toolbar or status
// bar), over the classroom (the 3D prototype), which fills the window (or the
// space scene, the landing-scene prototype, where its local files are): its
// content is anchored on the left with no card around it, so the whole scene
// shows (IntroPanel). Scrolls itself if the window is too short. Inside a
// profile it offers Switch profile below the content (SLJ-57): onboarding has
// no sidebar, whose menu is where it lives otherwise. The launcher (which uses
// this layout too) has nothing to switch from.
//
// A button in the corner stops or plays the classroom's animation: Reduce
// motion, the same as Settings → Interface (src/lib/reduced-motion.ts).
export const OnboardingLayout = () => {
  const { t } = useTranslation();
  const { data: profilesState } = useProfilesStateQuery();

  return (
    <main className="relative flex min-h-0 flex-1 items-center overflow-y-auto px-6 py-8 sm:px-12">
      {hasSpaceScene ? <SpaceBackground /> : <ClassroomBackground />}
      <IntroPanel>
        <Outlet />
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
      <MotionToggle />
    </main>
  );
};

function MotionToggle() {
  const { t } = useTranslation();
  const { reduce, setReduce } = useReduceMotion();
  const label = reduce ? t("classroom.startMotion") : t("classroom.stopMotion");

  return (
    <div className="absolute top-3 right-3">
      <Tooltip>
        <TooltipTrigger render={<span className="inline-flex" />}>
          <Button
            aria-label={label}
            aria-pressed={reduce}
            data-testid="classroom-motion-toggle"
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

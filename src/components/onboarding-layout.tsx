import { Pause, Play, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";

import { ClassroomBackground } from "@/components/classroom/classroom-background";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useProfilesStateQuery } from "@/lib/profiles-queries";
import { useReduceMotion } from "@/lib/reduced-motion";

// Onboarding keeps its centred card, directly on the app frame (no page panel,
// toolbar or status bar). Scrolls itself if the window is too short. Inside a
// profile it offers Switch profile below the card (SLJ-57): onboarding has no
// sidebar, whose menu is where it lives otherwise. The launcher (which uses
// this layout too) has nothing to switch from.
//
// Behind the card, the classroom (the 3D prototype), with a button in the
// corner to stop or play its animation: Reduce motion, the same as Settings →
// Interface (src/lib/reduced-motion.ts).
export const OnboardingLayout = () => {
  const { t } = useTranslation();
  const { data: profilesState } = useProfilesStateQuery();

  return (
    <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-4">
      <ClassroomBackground />
      <MotionToggle />
      <section className="relative flex w-full max-w-2xl flex-col items-center gap-3">
        <Card className="w-full overflow-hidden">
          <CardContent>
            <Outlet />
          </CardContent>
        </Card>
        {profilesState?.active && (
          <Button
            data-testid="onboarding-switch-profile"
            onClick={() => void window.profiles.switchProfile()}
            size="sm"
            variant="secondary"
          >
            <Users aria-hidden="true" />
            {t("menu.switchProfile")}
          </Button>
        )}
      </section>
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

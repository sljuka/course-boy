import { ALargeSmall } from "lucide-react";
import { useTranslation } from "react-i18next";

import { PlayerIconButton } from "@/components/course-player/player-icon-button";
import { useLargeLessonText } from "@/lib/use-large-lesson-text";

// The player's Aa button: lessons, their timeline and tests read larger
// (SLJ-251). The student's choice, saved in the profile, for every course.
export function LargerTextToggle() {
  const { t } = useTranslation();
  const [large, setLarge] = useLargeLessonText();

  return (
    <PlayerIconButton
      label={t("lessonTimeline.largerText")}
      onClick={() => setLarge(!large)}
      pressed={large}
      testId="player-larger-text"
    >
      <ALargeSmall aria-hidden="true" />
    </PlayerIconButton>
  );
}

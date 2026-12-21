import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CircleOff } from "lucide-react";

import { timelineIconComponent } from "@/components/course-player/timeline-icons";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { IconChoice, IconChoiceGrid } from "@/components/ui/icon-choice";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isNamedTimelineIcon } from "@/lib/lesson-timeline";
import { TIMELINE_ICON_GROUPS } from "@/lib/timeline-icon-set";

// A timeline point's icon (SLJ-259): a button showing the chosen one, which
// opens the whole set in its groups (history first) to pick from, or none.
export function TimelineIconPicker({
  icon,
  id,
  onChange,
}: {
  icon: string | undefined;
  id: string;
  onChange: (icon: string | undefined) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const Current = timelineIconComponent(icon);
  const pick = (next: string | undefined) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <Button
            aria-label={Current ? `${t("lessonTimeline.icon")}: ${iconLabel(icon as string, t)}` : undefined}
            data-testid="timeline-icon"
            id={id}
            type="button"
            variant="outline"
          >
            {Current ? <Current aria-hidden="true" className="size-4" /> : <CircleOff aria-hidden="true" className="size-4" />}
            {/* Only a named icon's name is in the teacher's language. */}
            {!Current ? t("lessonTimeline.icons.none") : isNamedTimelineIcon(icon) && t(`lessonTimeline.icons.${icon}`)}
          </Button>
        }
      />
      <PopoverContent aria-label={t("lessonTimeline.icon")} className="max-h-[min(26rem,var(--available-height))] w-80" data-testid="timeline-icon-picker">
        <div className="flex flex-col gap-3">
          <IconChoiceGrid>
            <IconChoice
              aria-label={t("lessonTimeline.icons.none")}
              aria-pressed={!Current}
              data-testid="timeline-icon-none"
              onClick={() => pick(undefined)}
              title={t("lessonTimeline.icons.none")}
            >
              <CircleOff aria-hidden="true" />
            </IconChoice>
          </IconChoiceGrid>
          {TIMELINE_ICON_GROUPS.map((group) => (
            <div className="flex flex-col gap-1.5" key={group.id}>
              <Eyebrow size="small">{t(`lessonTimeline.iconGroups.${group.id}`)}</Eyebrow>
              <IconChoiceGrid>
                {group.icons.map((name) => {
                  const Icon = timelineIconComponent(name);
                  if (!Icon) return null;
                  const label = iconLabel(name, t);
                  return (
                    <IconChoice
                      aria-label={label}
                      aria-pressed={icon === name}
                      data-icon={name}
                      key={name}
                      onClick={() => pick(name)}
                      title={label}
                    >
                      <Icon aria-hidden="true" />
                    </IconChoice>
                  );
                })}
              </IconChoiceGrid>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// What an icon is called: a named icon's name in the app's language; the
// others by their Lucide name ("flask conical"), which is all they have.
function iconLabel(icon: string, t: (key: string) => string): string {
  return isNamedTimelineIcon(icon) ? t(`lessonTimeline.icons.${icon}`) : icon.replaceAll("-", " ");
}

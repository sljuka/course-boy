import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { History, ImagePlus, Trash2 } from "lucide-react";

import { CourseBlockCard } from "@/components/editor-prototype/course-block-card";
import { useDocumentEditorContext } from "@/components/editor-prototype/document-editor-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { timelineIconComponent } from "@/components/course-player/timeline-icons";
import { TimelineIconPicker } from "@/components/editor-prototype/timeline-icon-picker";
import { useLessonTimelineState } from "@/components/editor-prototype/use-lesson-timeline-state";
import { TimelinePoint, TimelinePointBadge, TimelinePointImage } from "@/components/ui/timeline";
import { znamoAssetUrl } from "@znamo/course/course-assets";
import type { Locale } from "@/lib/i18n";
import { useCourseDetailsQuery, useUploadCourseAssetMutation } from "@/lib/course-queries";
import {
  isNamedTimelineIcon,
  timelineMarkersInMarkdown,
  timelineTypeName,
  timelineTypesInUse,
  type TimelineMarker,
} from "@/lib/lesson-timeline";

// The editor's form for a timeline point (SLJ-35, timeline-block.tsx): its
// name, year (or years, before the common era too), how the date is written,
// a caption, a small picture from the course's files, and what kind of event
// it is (SLJ-259): a type in the teacher's words, suggested from the types
// the course's events already have, and an icon from the app's set, in the
// point's circle or, with a picture, a badge on it (SLJ-250).
const parseYear = (text: string): number | undefined => {
  const year = Number.parseInt(text, 10);
  return Number.isFinite(year) && year > 0 ? year : undefined;
};

export function TimelinePointFields({
  marker,
  onChange,
}: {
  marker: TimelineMarker;
  onChange: (marker: TimelineMarker) => void;
}) {
  const { t } = useTranslation();
  const { courseId, locale } = useDocumentEditorContext();
  const upload = useUploadCourseAssetMutation();
  // What the event's type reads as now (a named icon's name when none is
  // written), so an event that already has one of the course's types isn't
  // offered them all.
  const currentType = timelineTypeName(marker, (icon) => t(`lessonTimeline.icons.${icon}`));
  const suggestions = suggestedTypes(useCourseTimelineTypes(courseId, locale), currentType);
  const Icon = timelineIconComponent(marker.icon);
  // As steps (SLJ-260), the bar ignores years: the fields hide, keeping them.
  const { steps } = useLessonTimelineState();
  // Years before the common era are stored negative; the fields show them
  // as written ("490" with "BC" ticked).
  const bce = (marker.year ?? 0) < 0;
  const update = (changes: Partial<TimelineMarker>) => onChange({ ...marker, ...changes });
  const withEra = (year: number | undefined, isBce: boolean) => (year === undefined ? undefined : isBce ? -year : year);
  const id = (field: string) => `timeline-${field}-${courseId}-${marker.label}`;

  function addImage() {
    upload.mutate(
      { courseId, kind: "image" },
      { onSuccess: (result) => result && update({ image: result.path }) },
    );
  }

  return (
    <CourseBlockCard
      hint={t("lessonTimeline.editorHint")}
      icon={History}
      testId="timeline-block"
      title={t("lessonTimeline.slashTitle")}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={id("label")}>{t("lessonTimeline.label")}</FieldLabel>
          <Input
            data-testid="timeline-label"
            id={id("label")}
            onChange={(event) => update({ label: event.target.value })}
            placeholder={t("lessonTimeline.labelPlaceholder")}
            value={marker.label}
          />
        </Field>
        {!steps && (
          <>
            <Field>
              <FieldLabel htmlFor={id("year")}>{t("lessonTimeline.year")}</FieldLabel>
              <Input
                data-testid="timeline-year"
                id={id("year")}
                inputMode="numeric"
                onChange={(event) => update({ year: withEra(parseYear(event.target.value), bce) })}
                value={marker.year === undefined ? "" : String(Math.abs(marker.year))}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={id("end-year")}>{t("lessonTimeline.endYear")}</FieldLabel>
              <Input
                id={id("end-year")}
                inputMode="numeric"
                onChange={(event) => update({ endYear: withEra(parseYear(event.target.value), bce) })}
                value={marker.endYear === undefined ? "" : String(Math.abs(marker.endYear))}
              />
            </Field>
            <Field className="sm:col-span-2" orientation="horizontal">
              <Checkbox
                checked={bce}
                id={id("bce")}
                onCheckedChange={(checked) =>
                  update({
                    endYear: withEra(marker.endYear === undefined ? undefined : Math.abs(marker.endYear), checked === true),
                    year: withEra(marker.year === undefined ? undefined : Math.abs(marker.year), checked === true),
                  })
                }
              />
              <FieldLabel htmlFor={id("bce")}>{t("lessonTimeline.bce")}</FieldLabel>
            </Field>
          </>
        )}
        <Field>
          <FieldLabel htmlFor={id("date-text")}>{t(steps ? "lessonTimeline.stepText" : "lessonTimeline.dateText")}</FieldLabel>
          <Input
            id={id("date-text")}
            onChange={(event) => update({ dateText: event.target.value })}
            placeholder={t(steps ? "lessonTimeline.stepTextPlaceholder" : "lessonTimeline.dateTextPlaceholder")}
            value={marker.dateText ?? ""}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={id("caption")}>{t("lessonTimeline.caption")}</FieldLabel>
          <Input id={id("caption")} onChange={(event) => update({ caption: event.target.value })} value={marker.caption ?? ""} />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {marker.image && (
          <div className="relative size-10 shrink-0">
            <TimelinePoint kind="picture" state="active" tabIndex={-1} x={20} y={20}>
              <TimelinePointImage alt="" src={znamoAssetUrl(courseId, marker.image)} />
              {Icon && (
                <TimelinePointBadge>
                  <Icon aria-hidden="true" />
                </TimelinePointBadge>
              )}
            </TimelinePoint>
          </div>
        )}
        <Field className="min-w-48 flex-1">
          <FieldLabel htmlFor={id("type")}>{t("lessonTimeline.type")}</FieldLabel>
          <Input
            data-testid="timeline-type"
            id={id("type")}
            onChange={(event) => update({ type: event.target.value === "" ? undefined : event.target.value })}
            placeholder={
              isNamedTimelineIcon(marker.icon) ? t(`lessonTimeline.icons.${marker.icon}`) : t("lessonTimeline.typePlaceholder")
            }
            value={marker.type ?? ""}
          />
        </Field>
        <Field className="w-auto">
          <FieldLabel htmlFor={id("icon")}>{t("lessonTimeline.icon")}</FieldLabel>
          <TimelineIconPicker icon={marker.icon} id={id("icon")} onChange={(icon) => update({ icon })} />
        </Field>
        {marker.image ? (
          <>
            <Field className="min-w-48 flex-1">
              <FieldLabel htmlFor={id("image-alt")}>{t("lessonTimeline.imageAlt")}</FieldLabel>
              <Input id={id("image-alt")} onChange={(event) => update({ imageAlt: event.target.value })} value={marker.imageAlt ?? ""} />
            </Field>
            <Button disabled={upload.isPending} onClick={addImage} size="sm" type="button" variant="secondary">
              {t("lessonTimeline.replaceImage")}
            </Button>
            <Button
              onClick={() => update({ image: undefined, imageAlt: undefined })}
              size="sm"
              type="button"
              variant="ghost"
            >
              <Trash2 aria-hidden="true" />
              {t("lessonTimeline.removeImage")}
            </Button>
          </>
        ) : (
          <Button
            data-testid="timeline-add-image"
            disabled={upload.isPending}
            onClick={addImage}
            size="sm"
            type="button"
            variant="secondary"
          >
            <ImagePlus aria-hidden="true" />
            {t("lessonTimeline.addImage")}
          </Button>
        )}
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="timeline-type-suggestions">
          <FieldDescription>{t("lessonTimeline.typesInCourse")}</FieldDescription>
          {suggestions.map((type) => {
            const SuggestionIcon = timelineIconComponent(type.icon);
            return (
              <Button
                key={type.name}
                onClick={() => update({ type: type.name, ...(type.icon ? { icon: type.icon } : {}) })}
                size="xs"
                type="button"
                variant="outline"
              >
                {SuggestionIcon && <SuggestionIcon aria-hidden="true" className="size-3.5" />}
                {type.name}
              </Button>
            );
          })}
        </div>
      )}
    </CourseBlockCard>
  );
}

// The course's types to offer under the type field: those containing what's
// typed so far, until it's one of them exactly; at most SUGGESTIONS.
const SUGGESTIONS = 8;

function suggestedTypes(types: { icon?: string; name: string }[], typed: string | undefined) {
  const query = (typed ?? "").trim().toLocaleLowerCase();
  if (types.some((type) => type.name.toLocaleLowerCase() === query)) return [];
  return types.filter((type) => type.name.toLocaleLowerCase().includes(query)).slice(0, SUGGESTIONS);
}

// The types the course's events already have, in the language being edited
// (every lesson's saved text; this one's newest edits count once saved).
function useCourseTimelineTypes(courseId: string, locale: Locale | undefined) {
  const { t } = useTranslation();
  const details = useCourseDetailsQuery(locale ? courseId : undefined, locale ?? "en");
  return useMemo(() => {
    const bodies = (details.data?.sections ?? []).flatMap((section) => section.lessons.map((lesson) => lesson.body));
    return timelineTypesInUse(bodies.flatMap(timelineMarkersInMarkdown), (icon) => t(`lessonTimeline.icons.${icon}`));
  }, [details.data, t]);
}

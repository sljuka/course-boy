import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarRange, Plus, Trash2 } from "lucide-react";

import { CourseBlockCard } from "@/components/editor-prototype/course-block-card";
import { useLessonTimelineState } from "@/components/editor-prototype/use-lesson-timeline-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimelineBandSwatch } from "@/components/ui/timeline";
import {
  TIMELINE_COLORS,
  TIMELINE_FONTS,
  TIMELINE_SCALES,
  type TimelineBar,
  type TimelineColor,
  type TimelinePeriod,
} from "@/lib/lesson-timeline";

// The editor's form for the lesson's timeline settings (SLJ-252,
// timeline-bar-block.tsx): how it shows the events (by year, or as steps in
// order, SLJ-260), the range of years it shows and its periods, each a name,
// its years and a color. As steps, years and periods hide (and are kept).
export function TimelineBarFields({ bar, onChange }: { bar: TimelineBar; onChange: (bar: TimelineBar) => void }) {
  const { t } = useTranslation();
  const { events, eventsWithoutYear } = useLessonTimelineState();
  const steps = bar.scale === "steps";
  const setPeriod = (index: number, changes: Partial<TimelinePeriod>) =>
    onChange({ ...bar, periods: bar.periods.map((period, at) => (at === index ? { ...period, ...changes } : period)) });

  function addPeriod() {
    const last = bar.periods.at(-1);
    const year = last?.endYear ?? bar.from ?? 1000;
    // A color not used yet, while there are any.
    const color = TIMELINE_COLORS.find((candidate) => !bar.periods.some((period) => period.color === candidate)) ?? "red";
    onChange({ ...bar, periods: [...bar.periods, { color, endYear: year + 100, label: "", year }] });
  }

  return (
    <CourseBlockCard
      hint={t("lessonTimeline.barHint")}
      icon={CalendarRange}
      testId="timeline-bar-block"
      title={t("lessonTimeline.barTitle")}
    >
      <Field className="w-72">
        <FieldLabel htmlFor="timeline-bar-scale">{t("lessonTimeline.scale")}</FieldLabel>
        <Select
          onValueChange={(value) => onChange({ ...bar, scale: value === "steps" ? "steps" : undefined })}
          value={bar.scale ?? "time"}
        >
          <SelectTrigger data-testid="timeline-bar-scale" id="timeline-bar-scale">
            <SelectValue>{(value: string) => t(`lessonTimeline.scales.${value}`)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {TIMELINE_SCALES.map((scale) => (
              <SelectItem key={scale} value={scale}>
                {t(`lessonTimeline.scales.${scale}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <FieldDescription>{t(steps ? "lessonTimeline.stepsHint" : "lessonTimeline.timeHint")}</FieldDescription>
      {/* By year, an event without one turns the whole bar into steps. */}
      {!steps && eventsWithoutYear > 0 && (
        <Alert data-testid="timeline-bar-missing-years" variant="warning">
          <AlertDescription>
            {t("lessonTimeline.missingYears", { count: eventsWithoutYear, total: events })}
          </AlertDescription>
        </Alert>
      )}
      {!steps && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="timeline-bar-from">{t("lessonTimeline.from")}</FieldLabel>
              <YearInput id="timeline-bar-from" onChange={(from) => onChange({ ...bar, from })} testId="timeline-bar-from" value={bar.from} />
            </Field>
            <Field>
              <FieldLabel htmlFor="timeline-bar-to">{t("lessonTimeline.to")}</FieldLabel>
              <YearInput id="timeline-bar-to" onChange={(to) => onChange({ ...bar, to })} testId="timeline-bar-to" value={bar.to} />
            </Field>
            <FieldDescription className="sm:col-span-2">{t("lessonTimeline.rangeHint")}</FieldDescription>
          </div>
          <FieldSet>
            <FieldLegend variant="label">{t("lessonTimeline.periods")}</FieldLegend>
            <FieldDescription>{t("lessonTimeline.periodsHint")}</FieldDescription>
            <Field className="w-56">
              <FieldLabel htmlFor="timeline-bar-font">{t("lessonTimeline.font")}</FieldLabel>
              <Select
                onValueChange={(value) => onChange({ ...bar, font: value === "serif" ? "serif" : undefined })}
                value={bar.font ?? "sans"}
              >
                <SelectTrigger data-testid="timeline-bar-font" id="timeline-bar-font">
                  <SelectValue>{(value: string) => t(`lessonTimeline.fonts.${value}`)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {TIMELINE_FONTS.map((font) => (
                    <SelectItem key={font} value={font}>
                      {t(`lessonTimeline.fonts.${font}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {bar.periods.map((period, index) => (
              <div className="grid items-end gap-3 sm:grid-cols-[1fr_7rem_7rem_9rem_auto]" data-testid="timeline-bar-period" key={index}>
                <Field>
                  <FieldLabel htmlFor={`timeline-period-${index}-label`}>{t("lessonTimeline.label")}</FieldLabel>
                  <Input
                    id={`timeline-period-${index}-label`}
                    onChange={(event) => setPeriod(index, { label: event.target.value })}
                    placeholder={t("lessonTimeline.periodLabelPlaceholder")}
                    value={period.label}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`timeline-period-${index}-year`}>{t("lessonTimeline.periodFrom")}</FieldLabel>
                  <YearInput
                    id={`timeline-period-${index}-year`}
                    onChange={(year) => year !== undefined && setPeriod(index, { year })}
                    value={period.year}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`timeline-period-${index}-end`}>{t("lessonTimeline.periodUntil")}</FieldLabel>
                  <YearInput
                    id={`timeline-period-${index}-end`}
                    onChange={(endYear) => endYear !== undefined && setPeriod(index, { endYear })}
                    value={period.endYear}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`timeline-period-${index}-color`}>{t("lessonTimeline.color")}</FieldLabel>
                  <Select onValueChange={(value) => setPeriod(index, { color: value as TimelineColor })} value={period.color ?? "red"}>
                    <SelectTrigger id={`timeline-period-${index}-color`}>
                      <SelectValue>{(value: string) => <ColorOption color={value as TimelineColor} />}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {TIMELINE_COLORS.map((color) => (
                        <SelectItem key={color} value={color}>
                          <ColorOption color={color} />
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Button
                  aria-label={t("lessonTimeline.removePeriod")}
                  onClick={() => onChange({ ...bar, periods: bar.periods.filter((_, at) => at !== index) })}
                  size="icon"
                  title={t("lessonTimeline.removePeriod")}
                  type="button"
                  variant="ghost"
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button className="self-start" data-testid="timeline-bar-add-period" onClick={addPeriod} size="sm" type="button" variant="secondary">
              <Plus aria-hidden="true" />
              {t("lessonTimeline.addPeriod")}
            </Button>
          </FieldSet>
        </>
      )}
    </CourseBlockCard>
  );
}

// A year as typed: a whole number, negative before the common era ("-490").
// Keeps what's typed while it isn't a year yet (a lone "-"), and reports
// empty as undefined.
function YearInput({
  id,
  onChange,
  testId,
  value,
}: {
  id: string;
  onChange: (year: number | undefined) => void;
  testId?: string;
  value: number | undefined;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      data-testid={testId}
      id={id}
      inputMode="numeric"
      onBlur={() => setDraft(null)}
      onChange={(event) => {
        const text = event.target.value.trim();
        setDraft(event.target.value);
        if (text === "") onChange(undefined);
        else if (/^-?\d{1,7}$/.test(text)) onChange(Number.parseInt(text, 10));
      }}
      value={draft ?? (value === undefined ? "" : String(value))}
    />
  );
}

function ColorOption({ color }: { color: TimelineColor }) {
  const { t } = useTranslation();
  return (
    <span className="flex items-center gap-2">
      <TimelineBandSwatch color={color} />
      {t(`lessonTimeline.colors.${color}`)}
    </span>
  );
}

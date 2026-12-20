import { useRef, useState } from "react";
import { Type, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { FontSample } from "@/components/ui/font-sample";
import { Input } from "@/components/ui/input";
import { useUploadCourseAssetBytesMutation } from "@/lib/course-queries";
import { courseFontStack, useCourseFontFace } from "@/lib/use-course-style";
import { assetExtensionsByKind } from "@matko/course/course-asset-id";
import {
  COURSE_FONT_USES,
  fontNameFromFilename,
  type CourseFontUse,
  type CourseStyle,
} from "@matko/course/course-style";

// Headings, period names and the first letter at first: a display font seldom
// reads well as all of a lesson's text, so that one is the teacher's choice.
const FIRST_USES: CourseFontUse[] = ["headings", "periods", "firstLetter"];
const FONT_ACCEPT = [...assetExtensionsByKind.font].join(",");

// How the course's lessons look (SLJ-258, `course.json` `style`): a large
// first letter, and the course's own font (one of its files, so it travels
// with the course) with where lessons use it. Saved with the course settings
// form it sits in.
export function CourseStyleSettings({
  courseId,
  onChange,
  value,
}: {
  courseId: string;
  onChange: (style: CourseStyle | null) => void;
  value: CourseStyle | null;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [failed, setFailed] = useState(false);
  const { isPending, mutateAsync: uploadAssetBytes } = useUploadCourseAssetBytesMutation();
  const font = value?.font;
  useCourseFontFace(courseId, font?.file);

  // Drops the style altogether once nothing is left in it.
  const update = (next: CourseStyle) => onChange(next.firstLetter || next.font ? next : null);

  const addFont = async (file: File | undefined) => {
    if (!file) return;
    setFailed(false);
    try {
      const result = await uploadAssetBytes({ courseId, data: await file.arrayBuffer(), filename: file.name, kind: "font" });
      update({ ...value, font: { file: result.path, name: fontNameFromFilename(file.name), use: font?.use ?? FIRST_USES } });
    } catch {
      setFailed(true);
    }
  };

  const toggleUse = (use: CourseFontUse, checked: boolean) => {
    if (!font) return;
    const uses = checked ? [...font.use, use] : font.use.filter((candidate) => candidate !== use);
    update({ ...value, font: { ...font, use: COURSE_FONT_USES.filter((candidate) => uses.includes(candidate)) } });
  };

  return (
    <FieldGroup data-testid="course-style-settings">
      <FieldLabel htmlFor="course-style-first-letter">
        <Field orientation="horizontal">
          <Checkbox
            checked={value?.firstLetter === "large"}
            data-testid="course-style-first-letter"
            id="course-style-first-letter"
            onCheckedChange={(checked) => {
              const { firstLetter: _firstLetter, ...rest } = value ?? {};
              update(checked === true ? { ...rest, firstLetter: "large" } : rest);
            }}
          />
          <FieldContent>
            <FieldTitle>{t("courseStyle.firstLetter")}</FieldTitle>
            <FieldDescription>{t("courseStyle.firstLetterHint")}</FieldDescription>
          </FieldContent>
        </Field>
      </FieldLabel>

      <Field>
        <FieldTitle>{t("courseStyle.font")}</FieldTitle>
        <FieldDescription>{t("courseStyle.fontHint")}</FieldDescription>
        {font && (
          <FontSample data-testid="course-style-font-sample" fontFamily={courseFontStack(courseId, font.file)}>
            {t("courseStyle.sample")}
          </FontSample>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <input
            accept={FONT_ACCEPT}
            className="hidden"
            data-testid="course-style-font-input"
            onChange={(event) => {
              void addFont(event.target.files?.[0]);
              event.target.value = "";
            }}
            ref={inputRef}
            type="file"
          />
          <Button
            data-testid="course-style-add-font"
            disabled={isPending}
            onClick={() => inputRef.current?.click()}
            size="sm"
            variant="outline"
          >
            <Type aria-hidden="true" />
            {font ? t("courseStyle.replaceFont") : t("courseStyle.addFont")}
          </Button>
          {font && (
            <Button
              data-testid="course-style-remove-font"
              onClick={() => {
                const { font: _font, ...rest } = value ?? {};
                update(rest);
              }}
              size="sm"
              variant="ghost"
            >
              <X aria-hidden="true" />
              {t("courseStyle.removeFont")}
            </Button>
          )}
        </div>
        {failed && <FieldError>{t("courseStyle.fontFailed")}</FieldError>}
      </Field>

      {font && (
        <>
          <Field className="max-w-sm">
            <FieldLabel htmlFor="course-style-font-name">{t("courseStyle.fontName")}</FieldLabel>
            <Input
              data-testid="course-style-font-name"
              id="course-style-font-name"
              onChange={(event) => update({ ...value, font: { ...font, name: event.target.value } })}
              value={font.name}
            />
          </Field>
          <Field>
            <FieldTitle>{t("courseStyle.useFor")}</FieldTitle>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {COURSE_FONT_USES.map((use) => (
                <Field className="w-auto" key={use} orientation="horizontal">
                  <Checkbox
                    checked={font.use.includes(use)}
                    data-testid={`course-style-use-${use}`}
                    id={`course-style-use-${use}`}
                    onCheckedChange={(checked) => toggleUse(use, checked === true)}
                  />
                  <FieldLabel htmlFor={`course-style-use-${use}`}>{t(`courseStyle.uses.${use}`)}</FieldLabel>
                </Field>
              ))}
            </div>
          </Field>
        </>
      )}
    </FieldGroup>
  );
}

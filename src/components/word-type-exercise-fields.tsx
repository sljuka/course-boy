import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ExerciseMoreOptions, hasMoreOptionsSet } from "@/components/exercise-kinds/exercise-more-options";
import { Check, Plus, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ColorPickerField } from "@/components/color-picker-field";
import { ColorSwatch } from "@/components/ui/color-swatch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WordTypeTokens } from "@/components/word-type-tokens";
import type { WordTypeTestExercise } from "@/components/test-editor-prototype-types";
import {
  addWordType,
  removeWordType,
  updateColor,
  updateIcon,
  updateName,
  updatePrompt,
  updateSymbol,
  updateText,
  validate,
} from "@/components/exercise-kinds/word-types-logic";
import type { FieldsComponentProps } from "@/components/exercise-kinds/types";
import { MAX_WORD_TYPE_ICON_LENGTH } from "@matko/course/exercise-kinds/word-types";
import { extractMarkedWordTypeIds, parseWordTypeMarkup } from "@matko/course/word-type-markup";

function WordTypeColorField({
  onChange,
  value,
}: {
  onChange: (color: string) => void;
  value: string;
}) {
  const { t } = useTranslation();

  return (
    <ColorPickerField
      onChange={onChange}
      trigger={<Button aria-label={t("wordTypeEditor.chooseColor")} className="h-8 w-8" size="icon" variant="ghost" />}
      value={value}
    >
      <ColorSwatch className="size-5" color={value} />
    </ColorPickerField>
  );
}

const ICON_PLACEHOLDER_OPTIONS = [
  "🏀",
  "😊",
  "😎",
  "🙂",
  "🤖",
  "👦",
  "👧",
  "👷",
  "🏃",
  "💃🏻",
  "🌸",
  "🍉",
  "🍎",
  "🏥",
  "🏢",
  "🏠",
  "⚽",
  "🎲",
];

// Deterministic per-row (not re-randomized on every keystroke elsewhere in
// the form), but varied across rows since each word type's id is its own
// random string — purely a hint of what an icon could look like.
function pickIconPlaceholder(seed: string) {
  const hash = [...seed].reduce((sum, character) => sum + character.charCodeAt(0), 0);

  return ICON_PLACEHOLDER_OPTIONS[hash % ICON_PLACEHOLDER_OPTIONS.length];
}

function WordTypeIconField({
  onChange,
  placeholder,
  value,
}: {
  onChange: (icon: string) => void;
  placeholder: string;
  value: string;
}) {
  const { t } = useTranslation();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button aria-label={t("wordTypeEditor.chooseIcon")} className="h-8 w-16" variant="outline" />}
      >
        <span className={value ? undefined : "opacity-40"}>{value || placeholder}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={() => onChange("")}>
          <span>{t("wordTypeEditor.noIcon")}</span>
          {!value && <Check aria-hidden="true" className="ml-auto h-4 w-4" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {ICON_PLACEHOLDER_OPTIONS.map((icon) => (
          <DropdownMenuItem key={icon} onClick={() => onChange(icon)}>
            <span>{icon}</span>
            {value === icon && <Check aria-hidden="true" className="ml-auto h-4 w-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <div className="px-1.5 py-1">
          {/* stopPropagation: the menu's own keydown handling (arrow-key
              navigation, typeahead) otherwise swallows every keystroke
              before it reaches this field, even though it's genuinely
              focused. */}
          <Input
            aria-label={t("wordTypeEditor.customIcon")}
            maxLength={MAX_WORD_TYPE_ICON_LENGTH}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => event.stopPropagation()}
            placeholder={t("wordTypeEditor.customIconPlaceholder")}
            value={value}
          />
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function WordTypeExerciseFields({
  exercise,
  locale,
  moreOptions,
  onChange,
}: FieldsComponentProps<WordTypeTestExercise>) {
  const { t } = useTranslation();
  const prompt = exercise.locales[locale]?.prompt ?? "";
  const text = exercise.locales[locale]?.text ?? "";
  const validation = validate(exercise, locale);

  const previewWordTypes = useMemo(
    () =>
      exercise.wordTypes.map((wordType) => ({
        color: wordType.color,
        icon: wordType.icon,
        id: wordType.id,
        name: wordType.names[locale] ?? "",
        symbol: wordType.symbol,
      })),
    [exercise.wordTypes, locale],
  );

  const previewTokens = useMemo(() => {
    const symbolToId = new Map(
      exercise.wordTypes
        .filter((wordType) => wordType.symbol.trim().length > 0)
        .map((wordType) => [wordType.symbol, wordType.id]),
    );

    return parseWordTypeMarkup(text, symbolToId, exercise.everyWord === true);
  }, [exercise.everyWord, exercise.wordTypes, text]);

  // One entry per *marked word*, not per token — matches the compact,
  // text-token-free representation `WordTypeTokens` indexes into (the same
  // shape the player's decodeWordTypeSelections produces), otherwise a text
  // token between two marked words shifts every selection after it out of
  // alignment with the word it's meant to color.
  const previewSelections = useMemo(
    () => extractMarkedWordTypeIds(previewTokens),
    [previewTokens],
  );

  return (
    <>
      <Field>
        <FieldLabel htmlFor={`exercise-prompt-${exercise.id}-${locale}`}>
          {t("wordTypeEditor.promptLabel")}
        </FieldLabel>
        <Textarea
          className="min-h-0 resize-none overflow-hidden"
          id={`exercise-prompt-${exercise.id}-${locale}`}
          onChange={(event) =>
            onChange((currentExercise) => updatePrompt(currentExercise, locale, event.target.value))
          }
          placeholder={t("wordTypeEditor.promptPlaceholder")}
          rows={2}
          value={prompt}
        />
      </Field>

      <Field>
        <FieldLabel>{t("wordTypeEditor.wordTypesLabel")}</FieldLabel>
        <div className="flex flex-col gap-2">
          {exercise.wordTypes.map((wordType) => (
            <div className="flex flex-wrap items-center gap-2" key={wordType.id}>
              <WordTypeColorField
                onChange={(color) =>
                  onChange((currentExercise) => updateColor(currentExercise, wordType.id, color))
                }
                value={wordType.color}
              />
              <Input
                aria-label={t("wordTypeEditor.name")}
                className="min-w-32 flex-1"
                onChange={(event) =>
                  onChange((currentExercise) =>
                    updateName(currentExercise, wordType.id, locale, event.target.value),
                  )
                }
                placeholder={t("wordTypeEditor.namePlaceholder")}
                value={wordType.names[locale] ?? ""}
              />
              <Input
                aria-label={t("wordTypeEditor.symbol")}
                className="w-14 text-center"
                maxLength={1}
                onChange={(event) =>
                  onChange((currentExercise) =>
                    updateSymbol(currentExercise, wordType.id, event.target.value),
                  )
                }
                placeholder={t("wordTypeEditor.nounSymbol")}
                value={wordType.symbol}
              />
              <WordTypeIconField
                onChange={(icon) =>
                  onChange((currentExercise) => updateIcon(currentExercise, wordType.id, icon))
                }
                placeholder={pickIconPlaceholder(wordType.id)}
                value={wordType.icon}
              />
              <button
                aria-label={t("wordTypeEditor.removeWordType")}
                className="inline-flex items-center text-muted-foreground hover:text-foreground"
                onClick={() =>
                  onChange((currentExercise) => removeWordType(currentExercise, wordType.id))
                }
                type="button"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <Button
          onClick={() =>
            onChange((currentExercise) => addWordType(currentExercise, [locale]))
          }
          size="sm"
          variant="ghost"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          {t("wordTypeEditor.addType")}
        </Button>
      </Field>

      <Field>
        <FieldLabel htmlFor={`exercise-text-${exercise.id}-${locale}`}>{t("wordTypeEditor.textLabel")}</FieldLabel>
        <Textarea
          className="min-h-0 resize-none overflow-hidden"
          id={`exercise-text-${exercise.id}-${locale}`}
          onChange={(event) =>
            onChange((currentExercise) => updateText(currentExercise, locale, event.target.value))
          }
          // The markers are the exercise's own syntax, passed as values so i18next shows them as typed.
          placeholder={t("wordTypeEditor.textPlaceholder", {
            noun: `{{${t("wordTypeEditor.nounSymbol")}}}`,
            verb: `{{${t("wordTypeEditor.verbSymbol")}}}`,
          })}
          rows={3}
          value={text}
        />
        <Label>
          <Checkbox
            checked={exercise.everyWord === true}
            onCheckedChange={(checked) => onChange((current) => ({ ...current, everyWord: checked === true }))}
          />
          {t("wordTypeEditor.everyWord")}
        </Label>
        {previewTokens.length > 0 && (
          // overflow-visible: the preview's floating word-type icons are
          // deliberately positioned outside normal flow and must not be
          // clipped by the Card's default overflow-hidden — `WordTypeTokens`
          // itself reserves headroom for them when any word type has an icon.
          <Card className="overflow-visible p-3">
            <WordTypeTokens
              selections={previewSelections}
              tokens={previewTokens}
              wordTypes={previewWordTypes}
            />
          </Card>
        )}
        {validation.status !== "idle" && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={validation.status === "valid" ? "success" : "warning"}>
              {t(`wordTypeEditor.validation.${validation.status}`)}
            </Badge>
            <CardDescription>{t(validation.message.key, validation.message.values)}</CardDescription>
          </div>
        )}
      </Field>
      {moreOptions && (
        <ExerciseMoreOptions defaultOpen={hasMoreOptionsSet(exercise)}>{moreOptions}</ExerciseMoreOptions>
      )}
    </>
  );
}

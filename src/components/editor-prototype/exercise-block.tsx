import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BlockNoteEditor } from "@blocknote/core";
import { createReactBlockSpec, useBlockNoteEditor } from "@blocknote/react";
import { FlaskConical } from "lucide-react";

import { ExerciseMediaView } from "@/components/course-player/exercise-media-view";
import { getExerciseMedia } from "@matko/course/exercise-media";
import { ExercisePromptHeader } from "@/components/course-player/exercise-prompt-header";
import { ExerciseMediaField } from "@/components/exercise-media-field";
import { ExerciseSpeechField } from "@/components/exercise-speech-field";
import { useDocumentEditorContext } from "@/components/editor-prototype/document-editor-context";
import {
  getExerciseKindEditor,
  listExerciseKindEditors,
} from "@/components/exercise-kinds/registry";
import { toSharedTestExerciseDefinition } from "@/components/test-editor-prototype-persistence";
import type { TestExercise } from "@/components/test-editor-prototype-types";
import { deriveExerciseResult } from "@/components/test-player/use-test-player-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { LocalesTabs } from "@/components/locales-tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ExerciseKind } from "@matko/course/course-package";
import {
  buildExerciseInstance,
  getExercisePromptSource,
} from "@matko/course/course-player-utils";
import { resolveSharedExerciseForPlayer } from "@matko/course/exercise-kinds/registry";
import { i18n, type Locale } from "@/lib/i18n";
import { exerciseSpeechLanguage } from "@matko/course/exercise-speech";
import { useAppState } from "@/lib/use-app-state";
import { courseSlashGroup } from "@/components/editor-prototype/course-slash-group";

function parseExercise(data: string): TestExercise | null {
  if (!data) {
    return null;
  }

  try {
    return JSON.parse(data) as TestExercise;
  } catch {
    return null;
  }
}

function ExerciseKindPicker({
  onChoose,
}: {
  onChoose: (kind: ExerciseKind) => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ExerciseKind>("numeric");

  return (
    <div className="flex w-full flex-col gap-2 rounded-lg border border-dashed border-border p-4">
      <Label htmlFor="inline-exercise-kind">{t("exerciseEditor.exerciseType")}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          onValueChange={(value) => value && setKind(value as ExerciseKind)}
          value={kind}
        >
          <SelectTrigger className="w-full sm:w-56" id="inline-exercise-kind">
            <SelectValue>{t(getExerciseKindEditor(kind).labelKey)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {listExerciseKindEditors().map((editor) => (
              <SelectItem key={editor.kind} value={editor.kind}>
                {t(editor.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={() => onChoose(kind)} size="sm">
          {t("exerciseEditor.addExercise")}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {t(getExerciseKindEditor(kind).descriptionKey, getExerciseKindEditor(kind).descriptionValues)}
      </p>
    </div>
  );
}

function ExerciseAuthoringCard({
  courseId,
  exercise,
  onChange,
  supportedLocales,
}: {
  courseId: string;
  exercise: TestExercise;
  onChange: (exercise: TestExercise) => void;
  supportedLocales: Locale[];
}) {
  const [activeLocale, setActiveLocale] = useState<Locale>(supportedLocales[0]);
  const FieldsComponent = getExerciseKindEditor(exercise.kind).FieldsComponent;

  return (
    // gap-4, not gap-3 — matches `ExercisePromptCard`'s own accordion content
    // spacing (test-editor-prototype-exercise-card.tsx) so a `FieldsComponent`
    // looks identical whether it's editing a test's exercise or this inline
    // one. No "Exercise · <kind>" header here either, unlike that reasoning
    // might suggest matching further — the surrounding block chrome (the
    // slash-menu item, the drag handle, the dashed border below) already say
    // "this is an exercise block"; the test card's own header exists because
    // an exercise there is one row in an otherwise unlabeled list.
    <div className="flex w-full flex-col gap-4 rounded-lg border border-dashed border-border p-4">
      <LocalesTabs
        activeLocale={activeLocale}
        locales={supportedLocales}
        onActiveLocaleChange={setActiveLocale}
        contentClassName="flex flex-col gap-4"
        renderContent={(locale) => (
          <FieldsComponent
            courseId={courseId}
            exercise={exercise}
            locale={locale}
            moreOptions={
              <>
                <ExerciseMediaField
                  courseId={courseId}
                  exercise={exercise}
                  locale={locale}
                  onChange={(updater) => onChange(updater(exercise))}
                />
                <ExerciseSpeechField exercise={exercise} onChange={(updater) => onChange(updater(exercise))} />
              </>
            }
            onChange={(updater) => onChange(updater(exercise))}
          />
        )}
      />
    </div>
  );
}

function ExercisePlayerCard({
  courseId,
  exercise,
}: {
  courseId: string;
  exercise: TestExercise;
}) {
  const { t } = useTranslation();
  const { locale } = useAppState();
  const [answer, setAnswer] = useState("");
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const courseExercise = useMemo(
    () =>
      resolveSharedExerciseForPlayer(
        toSharedTestExerciseDefinition(exercise),
        exercise.id,
        [locale],
        courseId,
      ),
    [courseId, exercise, locale],
  );
  const instance = useMemo(
    () => buildExerciseInstance(courseExercise),
    [courseExercise],
  );
  const result = hasSubmitted
    ? deriveExerciseResult(courseExercise, instance, answer, t)
    : null;
  const { AnswerComponent } = getExerciseKindEditor(courseExercise.kind);
  const promptSource = getExercisePromptSource(courseExercise, instance);

  return (
    <div
      className={
        "flex w-full flex-col gap-3 rounded-lg border p-4 transition-colors " +
        (result?.isCorrect
          ? "border-success"
          : hasSubmitted
            ? "border-warning"
            : "border-border")
      }
    >
      <ExerciseMediaView media={getExerciseMedia(courseExercise)} />
      <ExercisePromptHeader
        index={0}
        promptSource={promptSource}
        showIndex={false}
        speechLanguage={exerciseSpeechLanguage(courseExercise)}
      />
      <AnswerComponent
        exercise={courseExercise}
        index={0}
        instance={instance}
        onAnswerChange={(value) => {
          setAnswer(value);
          setHasSubmitted(false);
        }}
        value={answer}
      />
      {result && !result.isCorrect && (
        <Alert variant="warning">
          <AlertDescription>{result.feedback}</AlertDescription>
        </Alert>
      )}
      {result?.isCorrect && (
        <Alert variant="success">
          <AlertDescription>
            {t("courseDetails.inlineExerciseCorrect")}
          </AlertDescription>
        </Alert>
      )}
      <Button
        className="self-start"
        onClick={() => setHasSubmitted(true)}
        size="sm"
        type="button"
      >
        {t("courseDetails.checkAnswer")}
      </Button>
    </div>
  );
}

// `createReactBlockSpec` returns a factory (`(options?) => BlockSpec`), not
// the spec itself — called immediately here so consumers (`blocknote-schema.ts`)
// get a ready-to-use spec, matching how `defaultBlockSpecs`' entries are
// already plain specs, not factories.
export const exerciseBlockSpec = createReactBlockSpec(
  {
    type: "exercise",
    propSchema: { data: { default: "" } },
    content: "none",
  },
  {
    // A named function expression (not an arrow) so the react-hooks lint
    // rule recognizes this as a component by name and allows the hook calls
    // below — `createReactBlockSpec` really does mount this through React's
    // normal render pipeline (confirmed empirically), the plain arrow form
    // just doesn't look like a component to the rule.
    render: function ExerciseBlockRenderer(props) {
      const editor = useBlockNoteEditor();
      const { courseId, supportedLocales } = useDocumentEditorContext();
      const exercise = parseExercise(props.block.props.data);

      function updateExercise(nextExercise: TestExercise) {
        editor.updateBlock(props.block, {
          props: { data: JSON.stringify(nextExercise) },
        });
      }

      if (editor.isEditable) {
        if (!exercise) {
          return (
            <ExerciseKindPicker
              onChoose={(kind) =>
                updateExercise(
                  getExerciseKindEditor(kind).createExercise(supportedLocales),
                )
              }
            />
          );
        }

        return (
          <ExerciseAuthoringCard
            courseId={courseId}
            exercise={exercise}
            onChange={updateExercise}
            supportedLocales={supportedLocales}
          />
        );
      }

      if (!exercise) {
        return null;
      }

      return <ExercisePlayerCard courseId={courseId} exercise={exercise} />;
    },
  },
)();

/**
 * A custom block registered via `blockSpecs` doesn't automatically get a
 * slash-menu entry — this is the item `draft-document-editor.tsx` appends to
 * the default list so "/" can actually insert one.
 */
// Generic-erased on purpose, same as `ExerciseKindEditor<any, any, any>` in
// `registry.ts` — this only ever calls schema-agnostic editor methods.
export function createExerciseSlashMenuItem(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editor: BlockNoteEditor<any, any, any>,
) {
  return {
    aliases: ["exercise", "question", "quiz"],
    // Its own group, not "Advanced" — sharing a group name with a built-in
    // item (Table) produces a duplicate group header once the built-in item
    // gets filtered out of a narrowed query but the group name doesn't.
    group: courseSlashGroup(),
    // Same icon as a test's row in the explorer (course-structure-prototype.tsx)
    // — both represent the same underlying concept, a gradable exercise.
    icon: <FlaskConical size={18} />,
    onItemClick: () => {
      const currentBlock = editor.getTextCursorPosition().block;

      editor.insertBlocks(
        [{ type: "exercise", props: { data: "" } }],
        currentBlock,
        "after",
      );
    },
    // Built each time the slash menu opens, so the app's current language.
    subtext: i18n.t("exerciseEditor.slashSubtext"),
    title: i18n.t("exerciseEditor.exercise"),
  };
}

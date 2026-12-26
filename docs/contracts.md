# Contracts

> Cross-file invariants where editing one side breaks the other, **often silently**.
> Everything here is verified against the code, not aspirational. If you change one
> item in a list, change all of them in the same commit.
>
> Index: [CLAUDE.md](../CLAUDE.md:1)

## 1. Adding or changing an IPC method touches four files

There is no generated glue between the main process and the renderer. Every method on
`window.courses` / `window.preferences` exists in four independent places:

| # | File | What lives there |
|---|------|------------------|
| 1 | [electron/main.ts](../electron/main.ts:1) | `ipcMain.handle('courses:list', ...)` — the channel string and the real implementation |
| 2 | [electron/preload.ts](../electron/preload.ts:1) | `ipcRenderer.invoke('courses:list', ...)` — the **same** channel string |
| 3 | [electron/preload.ts](../electron/preload.ts:1) | `contextBridge.exposeInMainWorld('courses', {...})` — the `window` key and method name |
| 4 | [electron/electron-env.d.ts](../electron/electron-env.d.ts:25) | `interface Window { courses: { ... } }` — the hand-written type the renderer sees |

**Why this is a silent-failure contract, not just repetition:**

- Channel strings are plain strings on both sides. A typo in one is not a type error —
  `ipcRenderer.invoke` on an unregistered channel rejects at runtime only.
- `preload.ts` asserts its return types with `as Promise<CourseSummary[]>`. That is an
  unchecked assertion: if the handler in `main.ts` returns a different shape, TypeScript
  reports nothing, on either side. The renderer gets wrong data typed as right data.
- `electron-env.d.ts` is a hand-maintained mirror of `preload.ts`. Nothing verifies the
  two agree. A method can be present in the `.d.ts` and absent from the bridge — the
  renderer then compiles cleanly and throws `undefined is not a function` at runtime.

So: `npm run typecheck` passing tells you nothing about whether an IPC change is
correct. Exercise the path in the running app.

## 2. Shared types cross the process boundary by import, not by duplication

`electron/main.ts` and `electron/preload.ts` both import types from `src/`:

- `packages/course/src/course-package.ts` — `CourseSummary`, `CourseDetails`, and the
  `Create*Input` / `Update*Input` shapes
- `src/lib/i18n.ts` — the `Locale` union
- `src/lib/preferences.ts` — `UserPreferences`

Keep these **type-only** imports. Importing a runtime value from `src/` into the main
process pulls renderer code (and eventually DOM APIs) into a Node context. Note that
`main.ts` currently redeclares its own local `Category` / `UserRole` / `UserPreferences`
rather than importing them from `src/lib/preferences.ts` — that duplication is a live
drift risk, not a pattern to copy.

## 3. Locale key sets must match exactly

- The words are in [packages/locales/src/](../packages/locales/src/index.ts:1)
  (`@znamo/locales`, SLJ-187), one JSON file per language, shared by every app.
  `en.json` is the source of truth.
- `sr.json` and `sr-Cyrl.json` must have the **identical** key set — no missing keys, no
  orphans.
- The languages are the `locales` list in
  [packages/course/src/locale.ts](../packages/course/src/locale.ts:1), whose `Locale` type is
  what `main.ts` and `preload.ts` accept. `translations` in `@znamo/locales` is a
  `Record<Locale, …>` typed by `en.json`, so a language without its file, or a file
  missing a key of `en.json`, doesn't compile.
- `detectLocale()` in [src/lib/i18n.ts](../src/lib/i18n.ts:1) needs a matching branch per
  locale, and so does `phoneLocale()` in [mobile/src/lib/i18n.ts](../mobile/src/lib/i18n.ts:1).
- The top-level `mobile` key holds the phone app's words (SLJ-187 step 5) and belongs to
  the phone alone: the desktop never uses a `mobile.*` key, and the phone uses only
  `mobile.*` keys. Both apps load the whole files, so the parity rules above cover it. No
  plural keys there (`_one`/`_other`): Serbian would need a third form; counts are
  written "Lessons: {{count}}".

Enforced by `npm run check:i18n` (`packages/locales/check-i18n.mjs`, which also catches
extra keys) and the typecheck. The one allowed difference is plurals: a count's words are
keys ending in a plural form, and each language has the forms of its own plural rules
(`Intl.PluralRules`, as i18next asks for them): English `_one`/`_other`, Serbian also
`_few` (2–4, 22–24, …), without which i18next shows English for those numbers. The check
requires exactly those forms in each file. Adding a locale is therefore a five-place change: the JSON
file and its line in `translations`, the `locales` list, the `detectLocale()` and
`phoneLocale()` branches, and `src/lib/locale-flags.ts`.

## 4. Lesson block markers: known types are checked, unknown types are kept

[src/lib/lesson-content-markdown.ts](../src/lib/lesson-content-markdown.ts:1) serializes
each `EditorPrototypeBlock` as a `[znamo-block]: <> (type)` CommonMark link-reference
line followed by the block's body, and `markdownToBlocks` parses a lesson's stored
markdown back into blocks by matching that marker against `BLOCK_MARKER_PATTERN` in
[packages/course/src/lesson-block-markers.ts](../packages/course/src/lesson-block-markers.ts:1). The pattern
accepts **any** type name; whether this app version can read it is a separate check,
`isKnownBlockType`, backed by a `Record` over the block-type union, so adding a block type
without listing it there is a compile error.

This `EditorPrototypeBlock[]` model (not BlockNote's own block JSON) is still the
canonical, on-disk representation of a lesson's content — see "BlockNote is an editing
surface, not the format" below. `serializeBlock`/`parseBlockContent`'s switches over
`EditorPrototypeBlockType` have no `default` case, so TypeScript forces every block type
to be handled there.

**Unknown blocks (SLJ-36).** Lessons travel between app versions (P2P import), so a lesson
can contain a block type this version doesn't know, or an `exercise` of a kind it doesn't
have. Such a block becomes an `UnknownBlock` holding the marker's type name and its body
**exactly as read**, and `serializeBlock` writes it back unchanged. That round trip is the
contract: a version that drops or rewrites a block it doesn't understand destroys a newer
version's content the first time an older app saves the lesson. Along the way:

- [blocknote-translation.ts](../src/components/editor-prototype/blocknote-translation.ts:1)
  carries it as the `unsupported` BlockNote block
  ([unsupported-block.tsx](../src/components/editor-prototype/unsupported-block.tsx:1)),
  with the original type and body in its props. The editor shows it as a read-only
  placeholder; students see nothing for it, and
  [lesson-blocks.tsx](../src/components/course-player/lesson-blocks.tsx:1) shows a notice
  above the lesson instead.
- `transliterateSerbianMarkdown` ([packages/course/src/serbian-script.ts](../packages/course/src/serbian-script.ts:1))
  copies an unknown block's body unchanged rather than treating it as prose.

Only versions that already have this handling degrade gracefully, which is why it shipped
before any new block type. The first new one is `timeline` (SLJ-35): a point on the lesson's
timeline bar, one line of JSON (`src/lib/lesson-timeline.ts`: `label`, `year` negative before
the common era, optional `endYear`, `dateText`, `caption`, `image`, `imageAlt`, `type` and
`icon`). `icon` is a name from the icon set (`src/lib/timeline-icon-set.ts`): the named
icons `emperor`, `king`, `prince` (a ruler below a king), `person`, `battle`, `fortress`,
`church`, `document`, `state`, `migration`, and since SLJ-250 `coronation`, `treaty`,
`founding`, `death`, `discovery` and `uprising`, and since SLJ-259 about 200 Lucide icons
by their Lucide name (`flask-conical`, `sigma`, `leaf`, …) for any subject. Names are never
removed or renamed. An icon name this version doesn't draw is kept in the block and shown
as no icon; versions before SLJ-259 dropped every name but the named icons'. `type`
(SLJ-259) is what kind of event it is in the teacher's words (`"Bitka"`, `"Element
discovered"`), shown with the date and name when hovering an event; without it a named
icon's name stands in. There is no list of types: the editor suggests the ones the
course's lessons already use. Versions before SLJ-259 ignore `type`, and drop it if they
save the lesson. A point with both a picture and an icon shows the icon as a badge on the
picture, the kind of event; versions before SLJ-250 show only the picture. Versions
before SLJ-35 show the lesson without the bar and with the "needs a newer app" notice;
`transliterateSerbianMarkdown` converts its text fields (`type` too) but not `image` or
`icon`. Earlier versions collapse the whole lesson into one markdown
block when they meet an unknown marker.

The second is `timeline-bar` (SLJ-252): the lesson's timeline settings, one line of
JSON (`src/lib/lesson-timeline.ts`: optional `from` and `to`, the years the bar shows at
least, `font` (`"serif"`, or the app's sans when absent; another value reads as sans),
and `periods`, each a `label`, `year`, `endYear` and a `color` from `red`, `amber`,
`green`, `teal`, `blue`, `violet`; a color this version doesn't know is dropped and the
first is shown), and since SLJ-260 `scale`: `"steps"` shows the events as steps in the
lesson's order (an experiment's, a story's), evenly spaced, without years or periods,
which the block keeps (absent, or another value: by year). One per lesson, the first
counts; students see the periods as bands above the events, not as steps in reading.
Versions before SLJ-260 ignore `scale`: with years, they show the events on a time scale. Versions before SLJ-252 keep the block as written
and show the "needs a newer app" notice, the bar without bands, and the automatic range.
`transliterateSerbianMarkdown` converts its periods' names.

An `image` block is one picture line, `![alt](file "caption")`, and since SLJ-257 may
have a second line, `{"side":"left"}` or `{"side":"right"}`: the picture sits beside the
text, which flows around it in lessons and print (full width on a narrow column; in the
editor it stays full width, with a placement picker in its toolbar). Full-width pictures
have no second line, so they're written exactly as before. Versions before SLJ-257 can't
read a picture with the second line and show it empty: the maintainer chose this over a
new block type, since few students run older versions (SLJ-257).
`transliterateSerbianMarkdown` copies the side line unchanged.

`blockNoteBlocksToEditorPrototype`'s if-chain in
[blocknote-translation.ts](../src/components/editor-prototype/blocknote-translation.ts:1)
is still not exhaustive: its "everything else becomes a markdown run" fallback means a
forgotten case for a new block type degrades silently instead of failing to compile.
Extend `src/lib/lesson-content-markdown.test.ts`'s round-trip tests in the same commit
that adds a block type.

### BlockNote is an editing surface, not the format

[BlockNote](https://www.blocknotejs.org) is the document editor's UI (both for authoring,
`src/components/draft-details/draft-document-editor.tsx`, and for the student-facing
lesson view, `src/components/course-player/lesson-blocks.tsx` — the same component,
`editable={true}` vs `editable={false}`). It is never used for persistence: BlockNote's
own markdown import/export was tested and found to flatten a custom block (the exercise
block below) into unrecoverable plain text on export, so
[blocknote-translation.ts](../src/components/editor-prototype/blocknote-translation.ts:1)
translates directly between BlockNote's block JSON and `EditorPrototypeBlock[]` — the
`markdown` block type is the one exception, using BlockNote's own conversion as a purely
local, in-memory shape-conversion helper for a contiguous run of "everything that isn't
one of our other structurally-recognized types," never touching disk in that form.

A custom block registered in
[blocknote-schema.ts](../src/components/editor-prototype/blocknote-schema.ts:1) does not
automatically get a slash-menu entry or appear as a valid `render` prop shape the way the
docs imply — see the `exercise` block
([exercise-block.tsx](../src/components/editor-prototype/exercise-block.tsx:1)) for the
two gotchas found building it: `render` must be defined via `createReactBlockSpec` (from
`@blocknote/react`), not `createBlockSpec` (from `@blocknote/core`, which expects a raw
DOM-node-returning function, not JSX) — and the editor instance is obtained via the
`useBlockNoteEditor()` hook from inside the rendered component, not passed as a `render`
prop, despite what the hosted docs suggest. Its own slash-menu item is appended manually
in `draft-document-editor.tsx` via `SuggestionMenuController`.

The exercise block ([docs/persistence-notes.md](persistence-notes.md:1)'s "Inline
exercise blocks" section) reuses the exact `TestExercise` shape and
`toSharedTestExerciseDefinition`/`fromSharedTestExerciseDefinition` a test's own exercises
already use — see "Adding an exercise kind" below for that machinery — so it inherits
every kind's `FieldsComponent`/`AnswerComponent`/`grade()` unchanged. It branches its own
rendering on `useBlockNoteEditor().isEditable` rather than being a genuinely different
component per role.

## 5. Course packages on disk are a format, not an implementation detail

The layout under `courses/<course-id>/` is a contract between the reader
([packages/course/src/course-reader.ts](../packages/course/src/course-reader.ts:1), which every
app reads a course with through a small file-system interface, `CourseFiles`, SLJ-187; the
desktop's course list and details around it are
[electron/course-registry.ts](../electron/course-registry.ts:1)), the writer
([electron/course-paths.ts](../electron/course-paths.ts:1)), and the types in
`packages/course/src/course-package.ts`:

Courses live in the open
profile's folder, `<data folder>/profiles/<slug>-<16 chars>/`: `getLocalCoursesRoot()` is
`getProfileDataDir()/courses` (SLJ-57,
[electron/profile-context.ts](../electron/profile-context.ts:1)), and it changes when the
teacher switches profiles in the running app. They are **not** in the repo's
`courses/` directory, which is the bundled seed copied in on first run
(`bundledSeedCourseIds` in `course-paths.ts`, tracked by
`courses/.bundled-seed-state.json`). `courses/bundled.json` says where the seed is
published (`{ courses: [{ courseId, code, publisherId }] }`, SLJ-115): with a code, the
seed folder is a snapshot of a published version (with its drive's `source.json`), installed
like an imported course; with `code: null`, it's copied in as before.

```
courses/<course-id>/course.json                              # published manifest
courses/<course-id>/<section>/section.json
courses/<course-id>/<section>/<lesson>.json
courses/<course-id>/<section>/<test>.json                    # optional, one per lesson
courses/<course-id>/<section>/<section-test>.json             # optional, standalone — no parent lesson
courses/<course-id>/<section>/locales/<locale>/<lesson>.md
courses/<course-id>/<section>/locales/<locale>/intro.md       # optional section intro (SLJ-45)
courses/<course-id>/assets/<filename>                         # course-level, referenced by filename only
courses/<course-id>/draft/course.json                        # draft manifest
courses/<course-id>/draft/<section>/...
courses/<course-id>/draft/assets/<filename>
```

**Ids never change; order is a list (2026-10-14).** A section's folder name, and a lesson's
or standalone test's file name, is its id: set once when it's created, never changed by
renaming or (later) reordering, because students' progress is kept under it, also across
versions. New ids are `<kind>-<title slug>-<4 random characters>`
(`section-addition-k3f9`, `lesson-introduction-x2pq`, `section-test-review-7hd0`), unique
within the course (`createStructureId` in
[electron/course-order.ts](../electron/course-order.ts:1); the patterns and `orderIds` in
[packages/course/src/course-order.ts](../packages/course/src/course-order.ts:1)). The order is kept apart:
`course.json` `sectionIds`, and each `section.json`'s `lessonIds` and `testIds`, updated by
every create and delete. The reader goes by the lists (`orderIds`), puts anything on disk
that isn't listed after them, and skips listed ids that are gone. Older packages have numbered
ids (`section-01-welcome`, `lesson-02-foo`) and no lists; they are ordered by that number,
as before. Release notes ignore a `section.json` change that only touches its lists.

**Version numbers are two numbers, `major.minor` (2026-10-09).** `course.json`'s
`version` (and `versionInfo` `{ major, minor, releaseType }`), the `versions/<x.y>/`
folder names, `release.json`'s `publishedVersion` and changelog entries all use it
(`packages/course/src/course-versioning.ts`). An update counts up the second number, a new edition
the first, which students are shown as a big change (`isMajor` in `course-sharing.ts`).
"Fixes mistakes" is the changelog's `recommended` flag, not a number. Packages written
before this with three numbers (`1.2.3`, or a `versionInfo.patch`) are refused as invalid,
with no migration: there were no users to migrate.

**Section summary and intro (SLJ-45).** A section's `section.json` `locales[<lang>].description`
is its **summary**: one line, at most 128 characters counted as people see them
(`countCharacters` in [packages/course/src/section-summary.ts](../packages/course/src/section-summary.ts:1)),
shown wherever sections are listed; an older, longer description is cut off with "…" when
shown, never on disk. A section's **intro** is an optional `locales/<lang>/intro.md` in the
lesson body format (`[znamo-block]` markers, the same reader and writer, so SLJ-36's
unknown-block handling applies). It is written in every language the course supports
when added (`updateLocalCourseSectionIntro`, Serbian generated like a lesson body), and
removed from all of them (`removeLocalCourseSectionIntro`); a missing file means no
intro. It is not a lesson: it doesn't make a section committable (a section still needs a
lesson or a section test), it has no test, and it isn't counted in the player's progress.
The player shows it as the section's first step under the id `intro-<section-id>`
(`introStepId`), through the lesson route. Release notes report it as
`{ target: "section-intro" }`, and a missing file inside it is located there.

`assets/` holds uploaded images/video/audio, and a course's own font (SLJ-258), at the course level (not per-lesson/section) —
`uploadLocalCourseAsset` in `course-paths.ts` only ever writes under `draft/assets/`, since
writers require `status === "draft"`. `uploadCourseAssetFromBytes` is the sibling used for
BlockNote's own "Upload from device" file input in the document editor (a `File` the
renderer already has, not a path for the main process to open its own dialog for) — same
validation, same `draft/assets/` destination, different entry point. Reads have to go through
`resolvePackageDirectoryCandidates()` (the same draft-then-published fallback used for
manifests) because the *player* can be viewing a published course while the *editor* only
ever needs the draft. Blocks store the filename only — no `assets/` prefix — and the
renderer never touches the filesystem directly; the `znamo-asset://<courseId>/<filename>`
protocol registered in `electron/main.ts` resolves and streams the file, rejecting any
filename containing `/`, `\`, or `..` via `resolveAssetFilename()` in
[packages/course/src/course-asset-id.ts](../packages/course/src/course-asset-id.ts:1) before it ever reaches the
filesystem, and then serving only a regular file whose real path (symlinks resolved) is
inside that `assets/` folder (`resolveAssetInside` in
[electron/asset-path.ts](../electron/asset-path.ts:1), SLJ-150; program images too).
Every answer carries `Access-Control-Allow-Origin: *`, and lesson videos load with
`crossOrigin="anonymous"` (`use-video-print-frames.ts`): the window, a `file://` page,
reads a video's first frame into a canvas to print it, and the newer Chromium treats a
`znamo-asset://` video as another origin. Without either side, the canvas is "tainted",
the frame can't be read, and the video prints as an empty box.

Asset filenames are **content-addressed**: `<slug-of-original-name>-<first 16 hex of the
file's sha256>.<ext>` (`createAssetFilename`). Assets are never edited after upload, so
uploading bytes the draft already holds — even under another original name — reuses the
existing file instead of storing a second copy (`storeCourseAsset` in `course-paths.ts`).
Older random-suffix names (`<slug>-<8 random chars>.<ext>`) stay valid; they're just not
deduplicated.

A cut version contains **only the assets its content references**: an asset counts as
referenced when its filename appears anywhere in the package's `.json`/`.md` text
(`getCourseAssetUsage` in `electron/course-asset-usage.ts`; `version-meta.json` and
`changelog.json` excluded, since they list paths and notes rather than content). The draft-vs-version badge ignores unreferenced assets for
the same reason. **After a successful cut, unreferenced assets are deleted from
`draft/assets/`** (`removeUnusedDraftAssets`; never from `versions/` — an older version
that still uses a file keeps its own hardlinked copy, and reverting to it brings the file
back). The cut dialog lists them first via `courses.getUnusedDraftAssets(courseId)`. Not
done on every edit: an abandoned upload or the editor's undo can still bring a reference
back before the next cut.

**Draft files are replaced, never edited in place.** Cut hardlinks files from the draft
into the version, and revert hardlinks them back, so a draft file and a version file can
share one inode. Every writer goes through `writeFileAtomic`/`copyFileAtomic`/
`storeCourseAsset` (write a temp file, then rename), which gives the draft a new inode and
leaves the version untouched. A write that truncates an existing draft file in place
(`fs.writeFile` on an existing path, or an external editor that saves in place) would
silently change every version hardlinked to it.

**Some files belong only to a cut version and never enter a draft:** `version-meta.json`
(file hashes) and `changelog.json` (release notes), both written by the cut itself
(`VERSION_ONLY_FILES` in `course-paths.ts`). A revert leaves them out, a cut never copies
them from the draft (and deletes any an older revert left behind), and the cut writes them
atomically. Until 2026-10-01 a revert copied `version-meta.json` into the draft as a
hardlink, and the next cut rewrote it in place, overwriting the older version's hashes.

**`changelog.json` (release notes, SLJ-27)** is cumulative and newest first:
`[{ version, cutAt, changes, notes?, recommended? }, …]` (`CourseChangelogEntry`). Each cut
writes the previous version's list plus a new entry, so the newest version alone holds the
whole history (a student who keeps only a few versions keeps it all). `changes` is data,
not prose (`CourseChange`: added/edited/removed section, lesson or test by title, course
fields, languages, file counts), computed by `computeCourseChanges`
(`electron/course-changes.ts`) against the newest version and rendered in the reader's
language (`describeCourseChange`). `notes` is the author's own text in their language;
`recommended` means "this version fixes mistakes". Its hash is in `version-meta.json` like
every file. Versions cut before 2026-10-01 have no changelog; the first cut afterwards
starts it.

That handler must answer a `Range` request with a real `206 Partial Content` (status,
`Content-Range`, `Content-Length`, read via `fs/promises`' `open`/`read` at the requested
offset) rather than the plain `200` `net.fetch(pathToFileURL(...))` returns on its own —
`net.fetch` does quietly honor an incoming `Range` header for a `file://` URL by slicing
the body, but without relabeling the response as `206`, and a `<video>` element then
throws `MEDIA_ELEMENT_ERROR: Format error` and refuses to play at all, rather than falling
back to reading the mislabeled body as a whole file. This isn't a rare edge case: an
unedited screen recording (`.mov`) routinely has its `moov` atom written after `mdat`, so
the player needs a real byte-range read to find it before it can play anything, not just
to support seeking within an already-playing video.

A test file is a sibling of the lesson it belongs to, in the same section directory, with
its filename fully derived from the lesson's: `lesson-foo-k3f9.json` pairs with
`test-foo-k3f9.json`. This derivation (`resolveTestIdForLesson` /
`resolveLessonIdForTest` in [packages/course/src/course-test-id.ts](../packages/course/src/course-test-id.ts:1)) is
the only thing that ties a test to its lesson — there is no `testId` field stored
anywhere, and a test has no independent identity or title. A lesson without a test simply
has no `test-*.json` file; `CourseLesson.test` is `null` in that case.

A **standalone test** (`CourseSectionTest` in
[packages/course/src/course-package.ts](../packages/course/src/course-package.ts:1)) is the other, independent way a
section can hold a test — no parent lesson, no document, its own real identity. Its file,
`section-test-<slug>-<random>.json`, is distinct from the `test-*` naming above precisely so a
directory scan can tell the two apart by filename alone, with no dependence on file
*absence* to infer meaning. Unlike a lesson/test pair, there's no document to justify
splitting metadata from content, so one file carries both: it's created with only
`id`/`slug`/`locales` (so the explorer tree has something to select before a single
exercise exists), then gains `template`/`exercises`/`structure` once the author saves —
`CourseSectionTest.test` is `null` until then. This is additive: existing courses' `lesson`/
`test` file pairs are untouched, read and written through the exact same paths they always
were.

**Graded tests (SLJ-135)** add optional fields, all missing on a practice test, so older
files read as practice tests and an older app reads a graded test as one:

- a test's `graded: true`, and its own `gradeBands` (only on a graded test the teacher
  gave its own; otherwise the course's apply);
- an exercise's `points` (a whole number 1–100), written only when it isn't the default
  10 (`DEFAULT_EXERCISE_POINTS`);
- a graded test's `partialCredit: true`: an exercise with several parts earns its points'
  share for the parts right, from each kind's `grade` (`GradeResult.share`, where a wrong
  pick takes a right one away: `partShare` in `packages/course/src/exercise-kinds/types.ts`);
- `course.json`'s `gradeBands`, written only once the teacher changes them.

`gradeBands` is a list of `{ min, color }` (1 to 8, each `min` a distinct whole percent,
`color` one of `GRADE_BAND_COLORS`), checked by `isGradeBands`; the rules for points,
percentages and bands live in [packages/course/src/grade-bands.ts](../packages/course/src/grade-bands.ts:1). A
test's older `strictAdvancement` field is no longer read: every practice test moves on only
after a correct answer.

**Final tests (SLJ-136)** add two more optional test fields: `includeCourseExercises: true`
(the test also uses the exercises of the course's other tests, except other tests that
include them too) and `exerciseCount` (how many to pick round robin; missing: all, and never
written with tag rules, which pick instead). Such a test is valid with no exercises of its
own (`isSharedTestDefinitionShape` in `packages/course/src/course-package-guards.ts`); an older app treats it as having none and hides it. The
pool is built in the player from the course's current tests
([packages/course/src/course-exercise-pool.ts](../packages/course/src/course-exercise-pool.ts:1)), never stored.

**Several solutions (SLJ-139)** on a numeric exercise: `solution` stays the first, the others
are `moreSolutions: [{ formula, precision }]`, and each language's `solutionLabels` names
them in order (written only with several). An older app reads only `solution`: one box,
graded on its own. A later solution's formula can use an earlier one's rounded result as
`solution1`, `solution2`… (`solveInOrder`). A student's answer to several boxes is a JSON
list of strings (`encodeNumericAnswers`); one box's is still the plain text.

**Formulas in a numeric prompt (SLJ-233):** a `{{…}}` in a numeric exercise's prompt or
hint holds a variable (`{{a}}`) or a formula over variables with the answer formula's
operators (`{{a * 100}}`); the player shows its value, bold in the prompt
([packages/course/src/template-variables.ts](../packages/course/src/template-variables.ts:1), one definition for
the editor, the runtime and the player). The format on disk is unchanged: it's still the
prompt's text. An older app, which only knows `{{name}}`, shows a formula as written, and
saving such an exercise in it keeps the text.

**`showSummary: false` (SLJ-140)** on a graded test turns off the summary of answers after
it (missing: shown). The summary asks each kind's runtime for `review` (the answer and the
correct one, part by part); a kind without it shows right or wrong only.

**`showStartScreen` (SLJ-137)** on a test: whether interactive mode opens on a start screen
(title, description, how many questions, graded and points). Missing means the default: shown
for a section's own test, not for a lesson's; the editor writes it only when the teacher
changes that.

**Course ids are opaque and random**: 16 lowercase base32 characters (`a–z`, `2–7`),
80 random bits, created by `createCourseId` in
[packages/course/src/course-id.ts](../packages/course/src/course-id.ts:1). The id is the course folder name,
the namespace its share drive key is derived from (`course-${courseId}` in the Bare
worker), and part of `znamo-asset://` URLs, so it never changes after creation. The
title lives only in `course.json` and changes freely; `course.json`'s `slug` is a
readable leftover of the title at creation, never used as an identifier. Every entry
point checks `isValidCourseId` before an id reaches a path: the main-process path
helpers (`resolveCourseRootPath` / `resolveCourseDirectoryPath` in `course-paths.ts`),
the `znamo-asset://` handler, version history, sharing, and the Bare worker's import
(`packages/p2p/src/course-id.cjs`, which mirrors the pattern — its test asserts the two agree).
Ids used to be title slugs; on the first launch after the change,
`removeLegacyIdCourses` deleted every course folder with a non-conforming name, once,
and the bundled course was re-seeded under its new id (`thys2vej6my5mpxt`).

Drafts live in a `draft/` subdirectory of the course root, so one course id can hold both
a published version and an in-progress draft. Writers resolve it via
`getDraftDirectoryPath()`; the draft manifest carries `status: "draft"` and every mutation
rejects if the manifest says otherwise.

Per [docs/persistence-notes.md](persistence-notes.md:1) this format is also the future
sharing/publishing unit, so drafts and published courses use the same package shape.
Changing it is a migration, not a refactor: existing course directories in users'
`userData` already use the current layout.

`course.json` carries **no `publisher` and no `distribution`** (removed 2026-09-28).
Where a course was published from goes in **`source.json`**,
`{ "driveKey": "<z32>", "publicId": "<16 chars>", "publisher": { "id": "<z32 creator key>" } }`
(`publicId`, since SLJ-55: the public id the code is derived from; the course's own id
stays in `course.json`, unchanged). The Bare worker
writes it into the course's drive root on every publish (SLJ-38), next to the version's
files but never into the teacher's `versions/<v>/`, so a version's hashes in
`version-meta.json` stay valid. An imported course therefore has one at its root. Import
refuses a course without one, or one whose `driveKey` isn't the code actually used
(`packages/p2p/src/course-source.cjs`). That proves consistency, not authorship: `publisher.id`
is proven only by the version's signature (next paragraph).
`publisher.name` (optional) is the teacher's Publisher name from Settings, written by the
worker at every publish when they have one; also a claim, so the app always shows it with
the Publisher ID ("Ana (4y9dgb89…)"), and a name the student gave them in Publishers
takes its place. Programs carry it the same way. A course maintained together carries every
maintainer's: `maintainers.members[].name`, and the owner's as `publisher.name`. Each
maintainer's app writes its own into its mailbox (`/profile.json`, `{ name }`), every
maintainer reads the others' there, and whoever proposes a version writes them all into its
`source.json` (`sourceFor` in `electron/maintainers.ts`). Students see the publisher and then
the other maintainers (`CourseSummary.publishedBy`, `publishersFromSource`). Where a
course comes from *on this device* (the code used at import) is app state, kept in the
main-process-only `course-sharing.json` electron-store file, never re-read from
`source.json` (see `electron/course-sharing.ts`).

**Signed versions (SLJ-18).** At every publish the worker adds two fields to a course's
`source.json`: `versionMetaHash` (`"sha256:<hex>"`, the hash of `version-meta.json`, which
holds every other file's) and `signature` (hex), made with the publishing identity over the
drive's key, the Publisher ID and that hash (`packages/p2p/src/version-record.cjs`; the
signed bytes and their `matko-version-record/1` context never change, contract 14). The
drive's key is in it so that a record copied into another drive proves nothing there.
- **Import and update** check the signature, then every file, before main or the worker
  changes anything in the folder (landing an import rewrites `course.json`'s `status`). A
  mismatch, or a missing or extra file, is refused (`COURSE_ALTERED`).
- **No signature is allowed**, and shown as "Not confirmed": courses published before this,
  courses with several maintainers (one person's signature doesn't show the others agreed),
  and versions whose files don't match their own hashes, which publish unsigned with a
  warning in the log. An unsigned update to a confirmed course is accepted too: only the
  publisher's identity can write to that drive.
- **A signature for another version** ("incomplete") means a new one is still being
  published, since its files arrive before its signature: an update waits for it.
- `publisherConfirmed` in `course-sharing.json` records the result for the drive followed; a
  course that moves has to be confirmed again. Programs and channels aren't signed.

**"This course moved" (SLJ-11).** A course's drive can say where it continues:
`source.json` gains `"movedTo": { "driveKey": "<z32>" }`, written into the *old* drive
(`writeMovedNotice` in `packages/p2p/src/shared-course.cjs`) when the course becomes one shared by
several maintainers, with a new code. The notice counts only if it's the drive's own
(`driveKey` names that drive) and points elsewhere (`movedToKey` in
`packages/p2p/src/course-source.cjs`), so it's as trustworthy as whoever signs the old drive.
Students' apps then follow the new code (`course-sharing.ts`: `followed.driveKey` changes,
and the old code goes to `previousDriveKeys`, still shared so offline classmates find the
notice). An import from the old code goes to the new one before downloading anything.
The shared course's `source.json` keeps the original `publisher.id`, so updates from it
pass the same check.

**Courses maintained by several publishers (SLJ-11).** A shared course's drive is signed by
its maintainers' keys together (Hypercore manifests with several signers, via
`hyper-multisig`). A version goes online only when **more than half** of them approve it.
Its `source.json` adds
`"maintainers": { "members": [{ "mailboxKey", "maintainerKey", "publisherId" }], "quorum": n }`
(mailbox keys so a restore on a new computer can reach the others) and keeps
the original owner as `publisher.id`. How it fits together:

- **Code:** `packages/p2p/src/shared-course.cjs` (propose, review, sign, commit) and
  `packages/p2p/src/maintainers.cjs` (invites and mailboxes) carry it out. The worker command is
  `CMD.SHARED_COURSE` (25 in `packages/p2p/src/protocol.json`), with `op` naming the operation.
- **Decisions:** `electron/maintainers.ts` decides when, with its state in the profile's
  `maintainers.json` electron-store file. The renderer reaches it through
  `window.maintainers` (`maintainers:*` IPC).
- **Course boards (SLJ-149):** `packages/p2p/src/board-sync.cjs` carries messages and the
  moderation list between devices; `electron/course-boards.ts` decides which boards are
  open, through `window.boards` (`boards:*` IPC, and `boards:changed` to the window). The
  worker command is `CMD.BOARD` (26, `op` names the operation) and the event
  `EVENT.BOARD_CHANGED` (102). What's signed (messages, the moderation list) is a fixed
  byte layout in `packages/p2p/src/board-messages.cjs`: changing it makes every device refuse the
  others' messages, so it needs a new protocol name (`matko-board/2`).
- **Course activity (SLJ-168):** events travel on the board's channel; what's signed and
  sealed is in `packages/p2p/src/activity-events.cjs`. `electron/course-activity.ts` works them out
  from progress and sends them, and reads the teacher's totals, through `window.activity`
  (`activity:*` IPC, `activity:changed` to the window) and `progress.recordReachedEnd`.
  The worker ops are `activity` and `activityTotals` under `CMD.BOARD`, the event
  `EVENT.ACTIVITY_CHANGED` (103). A course's "Collect activity" is a field of the
  moderation list (version 2).
- **Publishers (SLJ-108):** the profile's address book, `electron/publishers.ts`, through
  `window.publishers` (`publishers:*` IPC). It derives entries from the followed courses
  and programs and the maintainers state; renaming fields there changes what it lists.
- **Mailboxes:** each maintainer has a mailbox drive per course (`/members.json` from the
  owner, `/proposal.json`, `/approvals/<hash>.json`, `/changes-requested/<hash>.json`) that
  the others follow. An approval is `{ response, spot }` (the spot since SLJ-109; a new
  computer rebuilds what it approved from it), so keep both when changing the format.
  `/withdrawn/<hash>.json` marks a proposal its author withdrew (SLJ-110); readers that
  don't know it would still list the proposal as waiting.
- **Generations (SLJ-70):** the shared course's spec includes `generation` (its
  namespace gets `-g<n>` from 1 on), recorded in `source.json` (`maintainers.generation`)
  and the owner's `/members.json` (with `pending`). A change of maintainers is a
  `/proposal.json` with `change: { generation, members, quorum, next }`; its approvals
  carry `responseNext`. Readers treat a missing `generation` as 0. Changing the namespace
  rule changes every shared course's code.
- **Invites:** `blind-pairing`. The code is the course's public id followed by the
  invite. It's for one publisher id: the joiner signs its answer with the key behind
  that id, and the owner's app refuses anyone else. It works once, for a week (SLJ-67).
- **Publishing:** a Publish of a shared course is a proposal.
- **One approval per spot:** an app never approves two versions for the same spot in
  the course's history (`approvedAt`).

**Updates skip files the installed version already has.** The worker compares the
drive's `version-meta.json` file hashes with the installed version's
(`unchangedFileKeys`) and leaves matching files alone, instead of comparing them by
streaming both copies. That matters most after a move, when this device holds none of
the new drive's blocks.

**Imported courses are kept as `versions/<v>/` + `release.json` (SLJ-40)**, the teacher's
layout minus the draft. `release.json`'s `publishedVersion` is the version in use, and
`packageDirectoryCandidates` in
[packages/course/src/course-reader.ts](../packages/course/src/course-reader.ts:1) (the desktop's
`resolvePackageDirectoryCandidates`) reads it (draft/ first,
then that version, then the root), so every reader and the `znamo-asset://` handler
follow it. The current version and the student's "Previous versions to keep" setting
(`previousVersionsToKeep`, default 2, 0–10) are kept. The worker still lands an import
root-only; `migrateImportedCourse` moves it right after, and at every start
`migrateImportedCoursesToVersionedLayout` moves courses imported before SLJ-40. It writes
`release.json` first and moves `course.json` last, so an interrupted run still finds a
root `course.json` and finishes next time, and readers fall back to the root meanwhile.
The bundled seed course stays root-only until it has a code in `courses/bundled.json`
(SLJ-115): then it's installed as `versions/<v>/` + `release.json` too, the shipped
version only when it's newer than every kept one, and a root copy from before is removed.

**A course brought back with a restored publishing identity (SLJ-54/55)** lands in the
teacher's layout, `draft/` + `versions/<v>/` + `release.json`, from the published
version found among its students (`landRecoveredCourse` in `course-paths.ts`; built
in a `.recover-*` folder and renamed into place; `cleanUpInterruptedCourseUpdates`
removes leftovers). `source.json` is dropped from the version, as for every teacher
version: the next publish writes it into the drive again.

**Folders starting with `.` under `courses/` are never courses.** They're a download or an
update being put together (`.import-staging-*`, `.recover-*`, `.update-*`) and hold a
`course.json` of their own; the course list skips them (`listCourseRecords` in
`course-registry.ts`). Until 2026-10-07 it didn't, so a course still downloading counted
as "already on this device".

**Updating an imported course (SLJ-39/40)** goes through `applyImportedCourseUpdate` in
[electron/course-paths.ts](../electron/course-paths.ts:1). A version already kept
(the student went back) is just pointed at again. Otherwise:
1. Hardlink the current version into `versions/.staging-<v>-…`.
2. The worker mirrors the drive onto that copy.
3. Validate it: same id, the expected version, the recorded source, a publishable
   package.
4. Rename it to `versions/<v>/` and repoint `release.json`.
5. Prune old versions beyond the setting.

Going back is `switchImportedCourseVersion`: only `release.json` changes.
`cleanUpInterruptedCourseUpdates` removes a crash's staging folders at the next start.
**Anything that writes into a hardlinked copy must replace files, never write them in
place.** That's why the worker's Localdrive there is `{ atomic: true }`: Localdrive's
default opens existing files with `O_TRUNC`, which on a hardlink rewrites the previous
version too.
**No symlink from a drive ever reaches the disk** (SLJ-150): a drive's entries are whatever
its publisher chose, and Localdrive would recreate a symlink like `assets -> ../../..`, so
the next file written "into" it lands outside the course. Every copy of a drive onto disk
goes through `mirrorOntoDisk` / `mirrorWithProgress` in `packages/p2p/src/main.cjs`, which write
into a `NoSymlinkLocaldrive` (refuses symlink entries, failing the import or update) and
check the folder with `lstat` before and after
([packages/p2p/src/drive-safety.cjs](../packages/p2p/src/drive-safety.cjs:1)). Never mirror a drive into a
plain `Localdrive`. Hardlinks are ordinary files to `lstat` and pass. Whose course it is *on this device* is
never stored in the package, since
the same package is authored on one machine and imported on another:
`resolveCourseDistribution` in
[electron/course-registry.ts](../electron/course-registry.ts:1) derives
`CourseSummary.distribution` from the folder layout — a `draft/` means `"local"` (My
courses), the bundled seed id at its root means `"bundled"`, anything else is `"imported"`
(both listed on Home). `CourseSummary.isBuiltIn` marks the seed either way (the "Built in"
badge, hidden rather than removed). A leftover `distribution` field in an older or peer-supplied
`course.json` is ignored.

**`serbianScript` (SLJ-17)** is an optional `course.json` field,
`{ source: "sr" | "sr-Cyrl", keepAsIs?: string[] }`: the teacher writes Serbian in
`source` and the other script is generated from it. It is only valid on a course that
supports **both** `sr` and `sr-Cyrl` (the manifest validator rejects it otherwise), and
missing means both scripts are written by hand, which is how every course before it
works. The generated script is **written to disk on every save**, in the main process, so
a cut version or an imported course carries both scripts and no reader needs the
generator:

- every course content file is written through `writeCourseJsonFile` in `course-paths.ts`,
  which fills the generated locale of every per-locale map in it (`locales`, a word type's
  `names`, a region's `labels`/`answers`, …) from the source (`syncSerbianLocales` in
  [packages/course/src/serbian-script.ts](../packages/course/src/serbian-script.ts:1)). A new writer that
  bypasses it lets the two scripts drift;
- a lesson body or section intro save writes the generated `locales/<lang>/<lesson>.md`
  (or `intro.md`) from the source one and ignores anything sent for it
  (`withGeneratedLessonBody`);
- turning the setting on, or switching the source, regenerates the whole draft once
  (`regenerateSerbianScript`). Taking either Serbian locale off the course drops the
  setting.

Transliteration only touches prose: `{{…}}` placeholders, code, link targets, URLs, file
names, block markers, words with q/w/x/y and the course's `keepAsIs` words stay as
written. Cyrillic → Latin is exact; Latin → Cyrillic splits a few known digraphs
(`LATIN_DIGRAPH_EXCEPTIONS`, e.g. "nadživeti" → надживети). The setting is course
content, so changing it counts as a change since the last cut.

**`courseIndex` (SLJ-158)** is an optional `course.json` boolean: whether students can
open the course index beside a lesson in the player. Only `false` is ever written (the
teacher switched it off); missing means on, which is how every course before it works,
so readers must treat anything but `false` as on (`courseIndex !== false` in
`course-registry.ts`, exposed as `CourseDetails.courseIndex`). The manifest validator
(`isRawCourseManifest` in `packages/course/src/course-package-guards.ts`)
rejects a non-boolean. It's course content: changing it counts as a change since the last
cut (the Commit list says so) and reaches students with the next published version. It
only hides the index; it doesn't make students go in order (the course page still opens
any item).

**`style` (SLJ-258)** is an optional `course.json` object: how lessons look to students.
`{ firstLetter?: "large", font?: { file, name, use } }`. `firstLetter: "large"` opens each
lesson's first paragraph with a letter three lines tall. `font.file` is a font in the
course's `assets/` (asset kind `font`: `.woff2`, `.woff`, `.otf`, `.ttf`, at most 4 MB at
upload), `name` what the teacher calls it, and `use` where lessons use it: any of
`headings`, `text`, `periods` (timeline period names; it wins over the `timeline-bar`
block's own `font`) and `firstLetter`. Readers keep only what they understand
(`parseCourseStyle` in `packages/course/src/course-style.ts`), so a value from a newer app
or a hand edit drops that part instead of failing the course, and an older app ignores
the field. The player loads the file as a web font under a family of its own per course
and file (`znamo-course-<id>-<file>`, `use-course-style.ts`), which is why the window's
Content-Security-Policy allows `font-src znamo-asset:`; Chromium checks a web font before
using it and drops a broken one. Like any asset the file counts as used because its name
appears in `course.json`. It's course content: changing it counts as a change since the
last cut and reaches students with the next published version.

**`mnemonics` (SLJ-37)** is an optional field inside each language's entry in
`course.json`:
`locales[locale].mnemonics: { term, mnemonic, aliases?, showFirst? }[]`. Missing means
none. Each language has its own list, because terms are words of that language.

- **Fields:**
  - `mnemonic` is text and emoji, at most 24 characters counted as people see them
    (`Intl.Segmenter` graphemes).
  - `showFirst` is how many places in a lesson are marked; missing means 3.
  - `aliases` are other forms of the term (Serbian cases) and count toward the same
    `showFirst`.
- **Saving:** the rules are in [packages/course/src/mnemonics.ts](../packages/course/src/mnemonics.ts:1).
  `parseMnemonics` is applied by the main process on save
  (`updateLocalCourseDraftMetadata`) and by the player on read. Rows that aren't valid
  (empty, duplicate, too long) are dropped, not rejected, so a row still being typed in
  the editor never reaches disk half-done.
- **Lesson text is never changed.** A matched term is marked (dotted underline, the
  mnemonic in a tooltip, `MnemonicTerm` in `src/components/ui/mnemonic-term.tsx`) only
  where it's displayed:
  - **lessons:** `decorateBlocksWithMnemonics` wraps the term in a render-only `mnemonic`
    inline node, and only the player's schema (`lessonPlayerSchema`) has it;
  - **test prompts:** `InlineMarkdown`, and only in a test whose `showMnemonics` is true
    (a per-test field, missing = off);
  - **the teacher's editor:** ProseMirror decorations
    (`src/components/editor-prototype/mnemonic-decorations.ts`). They're drawn over the
    document and never enter it, so they can't be saved into a lesson. That's the reason
    for the `prosemirror-state` / `prosemirror-view` devDependencies; BlockNote already
    depends on them.
- **Serbian:** with `serbianScript`, the generated language's mnemonics come from the
  source like its title (`syncSerbianLocales`); emoji pass through.
- **Old apps:** an app from before this field rebuilds each language's entry from
  `title` and `description` when it saves course metadata, so it drops `mnemonics`. The
  save path now keeps every field it doesn't know (`...existing`), so a later field
  survives this version.
- **Versions:** changing mnemonics is a course change since the last cut
  (`field: "mnemonics"`).

### Programs (SLJ-32)

A **program** is an ordered set of courses with its own page, kept beside courses in the
profile, never inside one: course packages don't change.

```
programs/<program-id>/program.json     # the program (packages/course/src/program-package.ts)
programs/<program-id>/assets/<file>    # its logo and banner, content-addressed like course assets
```

- `program.json`: `formatVersion` (1), `id` (same shape as a course id), `defaultLocale`,
  `supportedLocales`, `locales[<lang>] { title, description }`, `logo` / `banner` (asset
  filenames or null), `theme` (below, or null), and `courses`: in
  order, each `{ code, courseId, snapshot }`. `code` is the course's share code (null
  for one of your own not published yet); the `snapshot` (titles and descriptions per
  language, languages, version, publisher) lets the program's page show the course before
  it's imported. Its `publisherId` and `publisherName` (optional) credit whoever
  published the course (SLJ-126): read from the course's `source.json` when it's added by
  code, and set to the curator's own when the program is published, for their courses in
  it. `isProgramManifest` checks every field on read and save; a newer
  `formatVersion` is told apart (`isNewerProgramFormat`).
- **`theme`:** one palette named after the app's own color variables
  (`PROGRAM_THEME_COLORS`: `background`, `foreground`, `primary`, `card`, `sidebar`, …),
  `#rrggbb` only; `background`, `foreground` and `primary` are required, the rest optional.
  `resolveProgramTheme` (`src/lib/program-theme.ts`) derives what's missing (real colors,
  so every pair can be contrast-checked). Its readability check (refusing a theme whose
  text doesn't read on its background, replacing any other pair that doesn't) is behind
  `enforceReadability`, **off for now** (2026-10-08) while the colors are explored. `ProgramThemeScope` sets it
  on the whole window (`:root` variables, and the `dark` class by the background's
  lightness) on the program's page and in its courses, and the editor's unsaved theme as
  a live preview; leaving restores the app's. Settings → Interface → "Use program
  colors" (`useProgramThemes`, on by default) turns it off.
- **No versions and no draft:** a program is its latest list. Writes are atomic
  (`writeFileAtomic`); `electron/program-paths.ts` is the only writer.
- **Images** are served as `znamo-asset://program-<id>/<file>` (a course id can't start
  with `program-`). Unused ones are not removed on save (a just-picked image could be
  deleted before the program points at it); cleanup belongs to publishing, like a course's
  unused assets at a cut.
- **Online (phase 2).** Publish in the program's editor mirrors `programs/<id>/` (unused
  images removed first, and the code filled in for your own courses published since they
  were added) into the program's own drive, with a `source.json` of `kind: "program"`.
  Its code comes from the publishing identity and the program's own number
  (`publicProgramId`, namespace `program-<publicId>`; `nextPublicIndex` in the
  `program-sharing` store, separate from courses', never reused), so it never changes.
  `electron/program-sharing.ts` reshares published programs and follows imported ones at
  every start. A program's code goes in the same Import box as a course's: the worker
  tells them apart by `/program.json` in the drive and lands it under `programs/`. An
  imported program follows its publisher on its own (no versions to offer): a changed
  drive is mirrored into a copy, validated, and swapped in (`applyProgramUpdate`).
  The courses a student has seen of it (`seenCourseIds`, in the `program-sharing` store)
  make the rest "New" until they open its page. `programs:peek-course` reads another
  publisher's `course.json` by its code, without importing it, to add the course to a
  program.
- **Restoring (phase 3).** "Restore from a file…" finds your programs too, on their own
  numbers, once the courses' search is done (`identity-restore.ts`). Each lands as your own
  program without the drive's `source.json` (`landRestoredProgram`) and is shared again by
  its code.
- **Channels (SLJ-31)** are programs marked `"kind": "channel"`, with `programs` (the
  programs shown on it: `{ code, programId, snapshot: { locales } }`) beside `courses`.
  Never listed as programs (My programs, Home's Programs); shown at `/channels/<id>`, and
  the profile's own edited at My channel (`program-sharing` store `ownChannelId`, created
  by `channels:own` the first time it's needed). Its `courses` are main's to keep
  (`electron/channels.ts`, newest first): a published course is on it when its
  `course-sharing` `published[id].onChannel` is true (set at its first publish unless
  turned off, never for courses published before channels; `channels:set-course-listed`
  changes it), and `updateProgram` keeps them over an editor save (`fromChannels` is
  main's own update). A listed course's `source.json` gains `"channel": { "driveKey" }`
  once the channel has a code (the worker's `writeSourceFile`; listed courses go online
  again when the channel first does). A student checks the claim against the channel:
  `channels:get-for-course` says `verified` only when the followed channel lists the
  course. The channel's name is the name the teacher's courses carry (`publisher.name`),
  so publishing the channel puts their courses online again.
- **Stars.** A starred program is kept in the student's progress store, beside the courses
  (`course-progress.json` `programs`, `progress:set-program-favorite`). It shows in the
  sidebar's Favorites and under Home's `:favorites`.

## 6. Design-system tier direction

`src/components/ui` is the bottom layer. It may import `@/lib/*`, `@/hooks/*`, and other
`@/components/ui/*` — never feature components or pages. Enforced by
`no-restricted-imports` in [eslint.config.mjs](../eslint.config.mjs:1).

`src/components/ui/tag.tsx` owns the canonical tag color palette as its `cva` variant
keys (`TagColor`, derived via `VariantProps`); `packages/course/src/course-tags.ts`'s `CourseTagColor`
is a type alias of it. This is the correct direction — the domain type narrows to what the
design-system primitive supports, not the reverse — so it's not a tier violation despite
`lib` importing from `ui`; the restriction only runs the other way.

## 7. Build output paths

- `package.json#main` is `dist-electron/main.js`.
- `vite.config.ts` decides that path via `vite-plugin-electron` entries
  (`electron/main.ts`, `electron/preload.ts`).
- `electron-builder.json5#files` lists `dist` and `dist-electron`.
- `main.ts` computes `APP_ROOT`, `MAIN_DIST` and `RENDERER_DIST` from `__dirname`
  relative to that output layout, and `createWindow()` loads
  `preload.mjs` — note the extension differs from the `.js` in `package.json#main`.

Changing the build tool means changing all four together. This is the contract the
planned electron-forge migration breaks first.

## 8. Adding an exercise kind touches two files (plus the shapes it needs)

Lesson tests support multiple exercise kinds (`numeric`, `multiple-choice`,
`word-types`, ...), dispatched through two small registries instead of hand-written
`if/else` chains, split exactly at the process boundary from contract 2 above:

| Registry | File | Used by |
|---|---|---|
| Pure runtime | [packages/course/src/exercise-kinds/registry.ts](../packages/course/src/exercise-kinds/registry.ts:1) | `packages/course/src/course-package-guards.ts` (save-time structural guard), `electron/course-registry.ts` (read-time locale collapsing), `course-player-utils.ts` (per-attempt instance building), `use-test-player-state.ts` (grading) |
| Renderer editor | [src/components/exercise-kinds/registry.ts](../src/components/exercise-kinds/registry.ts:1) | the "Add exercise" menu, the exercise card's field dispatch, draft↔shared persistence conversion, the player's answer/print-answer UI |

Both registries are typed `Record<ExerciseKind, ...>` (not an array + `.find`) so that
adding a value to the `ExerciseKind` union in
[packages/course/src/course-package.ts](../packages/course/src/course-package.ts:1) without registering it in
**both** registries is a compile error, not a silent fallthrough to numeric handling.

To add a kind:

1. Add the literal to `ExerciseKind` and write its three shapes in `course-package.ts`
   (player-facing `CourseExercise` member, on-disk `SharedTestExerciseDefinition`
   member) — these intentionally stay three separate, hand-written shapes (player /
   disk / draft-editor) rather than one unified type; see `src/components/
   test-editor-prototype-types.ts` for the third (draft) shape.
2. Create `packages/course/src/exercise-kinds/<kind>.ts` implementing `ExerciseKindRuntime`
   (`isValid`, `resolveForPlayer`, `buildInstance`, `grade`, and optionally `review` for
   a graded test's summary) — pure, no React, no filesystem, safe to import from
   Electron main. A kind with several parts (blanks, boxes, regions) returns from
   `grade` the `share` of parts right (partial credit) and `parts`, which are right.
   `buildInstance(exercise, random)` draws only from `random`, never `Math.random`: a
   test code (SLJ-232, [src/lib/test-code.ts](../src/lib/test-code.ts:1)) is the seed
   of that source, and rebuilds an attempt only if every draw comes from it.
3. Create `src/components/exercise-kinds/<kind>.tsx` implementing `ExerciseKindEditor`
   (`createExercise`, `validate`, `toShared`/`fromShared`, `FieldsComponent`,
   `AnswerComponent`, optional `PrintAnswerComponent`) — register it in both
   registries.

**Test codes are a seed, not a stored attempt (SLJ-232).** A code holds a seed and a
fingerprint of the test's content without its text (so it works in every language of the
course); the attempt is rebuilt by drawing again, in the same
order: the exercises picked (`buildTestExerciseSequence`), then each one's
`buildInstance`. The fingerprint catches a changed test, but not a changed way of
drawing: changing the order or number of draws in a kind or in test assembly makes codes
already printed give other numbers, without saying so. Such a change should say so in
its commit (and the release notes).

A kind with no `PrintAnswerComponent` simply never renders in the print pass — that is
the mechanism behind "multiple-choice and word-types are interactive-only."

`grade()` returns a plain `{isCorrect} | {isCorrect: false, isAnswered, ...}` result and
never calls `t(...)` — hint-formatting and translation are centralized once in
`use-test-player-state.ts` rather than duplicated per kind.

Tags are optional; when present they must be well-formed (`hasValidTags` in the runtime
types, which every kind's `isValid` calls first).

Both registries type their entries as `ExerciseKindRuntime<any, any>` /
`ExerciseKindEditor<any, any, any>` — a deliberate, narrow loss of per-kind type
precision at the registry boundary itself (an eslint-disable comment marks each spot).
Each kind's own module still gets full type safety internally; only code that looks a
kind up generically (rather than importing it directly) sees the erased type.

**Exercise media is not per kind** (SLJ-56). An optional image or video above the
prompt is stored the same way on every kind that has it: `media: { assetFilename,
kind: "image" | "video", decorative? }` on the exercise definition, and its alt text as
`locales[locale].mediaAlt` next to `prompt`/`hint`. It's handled once, around the
registries rather than inside a kind: `toShared`/`fromSharedTestExerciseDefinition` in
`test-editor-prototype-persistence.ts` (draft ↔ disk), `resolveSharedExerciseForPlayer`
(player), and `hasValidExerciseMedia` next to each kind's `isValid` in
`packages/course/src/course-package-guards.ts` (save and read). The pieces live in
[packages/course/src/exercise-media.ts](../packages/course/src/exercise-media.ts:1). A new kind gets media for
free; the region kinds opt out (`supportsExerciseMedia`), since their diagram is the
exercise. Being referenced by bare filename, the asset is counted by
`getCourseAssetUsage` and the missing-files check like any other.

**Read aloud is not per kind either** (SLJ-174): an optional `speech: { lang }` on the
exercise definition, `lang` one of `SPEECH_LANGUAGES` (the language the exercise's text
is in, not a voice: the voice and speed are the student's, in the profile's preferences,
`speechVoices` / `speechRate`). It travels the same way as media: `toShared` /
`fromSharedTestExerciseDefinition`, `resolveSharedExerciseForPlayer`, and
`hasValidExerciseSpeech` beside `hasValidExerciseMedia` in `packages/course/src/course-package-guards.ts`;
the pieces are in [packages/course/src/exercise-speech.ts](../packages/course/src/exercise-speech.ts:1), the
voices in `src/lib/speech.ts`. The player's 🔊 (`ReadAloudButton`) touches the system's
speech service only for an exercise that is read aloud: asking it for voices on every
exercise disturbed the app's menus in e2e.

**Listen and choose** (`listen-choose`, SLJ-175) uses `speech` as the language of its
hidden `spoken` text, so for it the field is required, and its prompt and options get no
generic 🔊 (`exerciseSpeechLanguage` skips it; its own Listen button plays `spoken`).
`spoken` and `optionImages` sit outside `locales` on purpose: generating the other Serbian
script must not transliterate the English word, and a picture is the same in every
language. Grading and the summary are multiple choice's.

**Match the pairs** (`match-pairs`, SLJ-176): `left[i]` goes with `right[i]` in every
language, the pictures (`leftImages` / `rightImages`) outside `locales`. The answer is a
JSON array, for each left item (by its index in the file) the right index it's paired
with or `null`; each pair is a part for partial credit. With `listenLeft`, the left items
are heard in `speech.lang` (required then) and never shown. They are in `locales` like
multiple choice's options, so generating the other Serbian script transliterates them
too: fine for a course in Serbian, wrong for foreign words heard in an `sr` course (the
same holds for options today).

**Put in order** (`put-in-order`, SLJ-177): `items` in the file are in the right order
(pictures in `images`, outside `locales`), shown shuffled, never already in order. The
answer is a JSON array of item indexes in the order the student tapped them; each item in
its place is a part for partial credit. `listen` works like Match the pairs' `listenLeft`.
Cards can also be dragged into place (SLJ-180, `src/components/put-in-order-sortable.tsx`,
with `@dnd-kit`): a drop writes the order of all the cards as shown, in the same answer
format, so dragging and tapping need nothing new on disk.

**Sort into groups** (`sort-groups`, SLJ-178): `groups` and `cards` per language,
`cardGroups[i]` (outside `locales`) the group card `i` belongs in, `cardImages` beside it.
The answer is a JSON array, for each card its group or `null` (still in the pile); each
card is a part. `noRightAnswer` makes it an activity: sorting every card is right.
Dragging is the component's own pointer handling (no library); tapping a card, then a
group, does the same.

**Find in the picture** (`find-in-picture`, SLJ-179): an ordinary picture
(`imageAssetFilename`) and `areas` (rectangles or ellipses, `x`/`y`/`width`/`height` as
fractions of the picture, `correct` or a decoy), outside `locales`; per language
`imageAlt` and optional `areaLabels`. It has no exercise media (the picture is the
exercise). The answer is `{ areas: id[], misses: [x, y][], points? }`: a tap on no area (more than
about 20 px from every one) is a miss and counts as wrong; `points` (where each area was
tapped) only places the ring, so hits and misses look the same until the check.

**Written calculation** (`column-arithmetic`, SLJ-231): written addition and subtraction,
the numbers stacked by place value as on squared paper. On disk only the rules: the
`operation` (`add`, 2 to 4 numbers; `subtract`, exactly 2, never below zero), each
number's range (`operands`, `{ min, max }`, up to 12 digits), `regrouping` (`required` /
`none`, missing: either), `gradeCarries` and the printed `space`. The numbers themselves
are drawn per attempt (the instance's `operands`), like numeric's variables. The answer
is `{ digits, carries }`, each a box per column, ones first; a borrow is noted like a
carry (a 1 over the column it goes into), so both operations check the same row. Each
digit is a part; the carries are parts only with `gradeCarries`. It prints the numbers
drawn for that sheet, which is why `PrintAnswerComponent` gets the `instance` too. Its
answer row's ones box has `data-autofocus`, which the one-at-a-time player focuses
before a kind's first field.

**An editor that doesn't know a field drops it on save.** `fromSharedTestExerciseDefinition`
rebuilds an exercise from the fields its version knows, so an app version from before
`speech` (or any later field) that edits and saves a test writes it back without that
field. Students' apps only read, so it matters only for teachers or maintainers on mixed
versions. Keeping unknown fields through a save would close this; not done yet.

## 9. The app frame: title bar, sidebar, status bar, and the page card

The native title bar is hidden (`titleBarStyle: 'hidden'` in
[electron/main.ts](../electron/main.ts:1)). The window is one fixed-height frame,
`AppShell` ([src/components/ui/app-shell.tsx](../src/components/ui/app-shell.tsx:1)):
title bar row (`AppTitleBar`) → main row (the route layout) → status bar row
(`AppFrameStatusBar`), all on the sidebar background. The route layout puts the page in a
rounded card, `PagePanel` ([src/components/ui/page-panel.tsx](../src/components/ui/page-panel.tsx:1)),
and **only the page's `PageBody` scrolls** — the window never does. Rules that span files:

- **Title bar height.** `titleBarOverlay.height` (Windows/Linux) and `trafficLightPosition`
  (macOS, centred in the bar) in `main.ts` must match `--app-titlebar-height` in
  [src/index.css](../src/index.css:1). The desktop sidebar container is `fixed` between
  `--app-titlebar-height` and `--app-statusbar-height`, so both variables must stay the
  real heights of those rows.
- **Pages render inside `PagePanel` and scroll only through `PageBody`.** Use `<Page>`
  ([src/components/page/page.tsx](../src/components/page/page.tsx:1)), which adds the
  toolbar and the `PageBody`. Nothing should size itself to `100vh`/`min-h-screen` or use
  `position: sticky` against the window: the window doesn't scroll, so those do nothing
  or overflow. Full height inside the main row is `min-h-0 flex-1`.
- **Printing undoes all of it.** `html/body/#root` are only clamped to the window height
  under `@media screen`; `AppShell`, `PagePanel`, `PageBody` and `Page`'s column carry
  `print:` resets (no fixed height, no overflow clipping, no margins/radius/border/
  background, no width cap), and the title bar, status bar and page toolbar are
  `print:hidden`. A new wrapper between the shell and the content needs the same resets,
  or printing outputs only what fits in the card. Checked by printing a long lesson and a
  test to PDF (`webContents.printToPDF`) and comparing page counts.
- **Anything drawn over the title bar must opt out of dragging.** The bar is a
  `-webkit-app-region: drag` region, and Electron gives drag regions priority over
  overlapping elements, so clicks in the top 42px of an overlay would move the window
  instead. `ui/dialog.tsx` and `ui/sheet.tsx` carry `[-webkit-app-region:no-drag]` on
  their overlays and popups; a new full-screen overlay needs the same. Clickable
  controls inside the bar go in `WindowTitleBarGroup`, which does this for them.
- **Frame slots filled from inside a layout.** The title bar and status bar sit outside
  every route layout. The sidebar toggle reaches the mounted layout's `SidebarProvider`
  through `RegisterTitleBarSidebarToggle` (`src/lib/use-title-bar-sidebar.ts`) — a new
  layout with a sidebar must render it inside its provider, or the button stays disabled.
  A layout puts content at the end of the status bar with `AppStatusBarEnd` (a portal;
  `src/lib/use-app-status-bar.ts`), as `CourseLayout` does for the editor's save status.
- **Layout-owned page slots.** The course editor is one route whose "pages" are explorer
  selections, so its layout supplies what every editor page shares: the breadcrumb trail
  (`LayoutBreadcrumbsContext`) and its in-page side panels (`PageSidePanelsContext`,
  `src/lib/use-page-side-panel.ts`): `left` is the explorer, `right` the course's
  Versions. `<Page>` renders each beside its `PageBody` (a drawer on narrow windows,
  see below) and its toggle at that end of the page's second row, the `PageActionBar` — the first
  row (`PageToolbar`) is breadcrumbs only, unless the page merges the two (`actionsInToolbar`:
  the lesson player, and every course editor page through the layout's
  `LayoutActionsInToolbarContext`), when the toggles sit at the ends of the breadcrumb row. The course page (Details, right) and the
  players (the course index, left, SLJ-158: `CourseIndexSidePanel`) provide their own.
  Each panel's open state persists in the preferences store (`explorerPanel`,
  `versionsPanel`, `courseInfoPanel`, `courseIndexPanel`), all validated in `main.ts` by
  `parseExplorerPanelPreference`; a new panel needs its key in `UserPreferences` on
  both sides and in that validation.
  Each editor page draws its own `<Page>`, so a panel's content would be mounted anew with
  every page. Content that must outlive a page (the explorer: a click that starts just
  before the page changes, collapsed sections) is rendered once by the layout with
  `usePersistentPanelContent` (`src/lib/use-persistent-panel-content.tsx`), and the panel
  gets its `outlet`, which only moves that one element between pages (SLJ-131).
- **Tabs** (SLJ-12). The title bar's tabs come after its buttons
  (`AppTabBar`, built from `WindowTitleBarTabs`/`WindowTitleBarTab` in
  `ui/window-title-bar.tsx`); the bar between and after them stays a drag region,
  each tab opts out. One router serves every tab (`AppTabsProvider`,
  `src/lib/app-tabs.tsx`; the model is `src/lib/tabs.ts`): the location is always
  the active tab's current entry, and every navigation the app makes (`navigate`, a
  link, a redirect, `location.hash`) is recorded in the active tab's history.
  Switching tabs and Back/Forward replace the location with the entry they move to.
  So **never navigate with `navigate(-1)` / `history.back()`**: it would be recorded
  as a new navigation; use the tabs' `back()`. Only the active tab's page is mounted,
  so a page left by a tab switch unmounts (and a draft editor saves) like any other.
  The tabs are saved in the profile's preferences (`tabs`, validated in `main.ts` by
  `parseTabsPreference`) and the active one opens when the window opens without a
  route (start, profile switch), not on a reload. Onboarding pages never go into a
  tab's history, and the launcher and onboarding have no tabs. ⌘W (Ctrl+W) closes the
  active tab: main catches it before the app menu (`before-input-event`, which only
  real input reaches, not Playwright's synthetic key presses) and sends
  `window:close-tab`; with one tab left the window asks to close (`window:close`).
  Tabs reorder by dragging (`app-title-bar/use-tab-drag.ts`: the drag stays inside the
  tab strip, which is no-drag, so the bar's empty part still moves the window) and with
  ⌘⇧← / ⌘⇧→ (Ctrl+Shift elsewhere; ignored while typing), through `moveTab` in
  `src/lib/tabs.ts` (SLJ-148). The first tab lines up with the page card
  (`app-title-bar/use-align-with-page.ts` measures `[data-slot="page-panel"]`, since
  the title bar can't read the sidebar's width): a new page layout without `PagePanel`
  leaves the tabs right after the bar's buttons.
  The course editor keeps its explorer selection in its address
  (`/drafts/<course>?node=<type>:<id>`, `src/lib/editor-node.ts`): `CourseLayout`
  writes it on every selection (a replace, no new history entry) and follows it when
  the address changes from outside (another tab on the same editor, Back/Forward),
  since the editor stays mounted across those. That's what lets an explorer node open
  in a new tab, and a tab come back to the node it showed.
- **Links to course content** (SLJ-60, SLJ-8): `znamo://course/<course>`,
  `znamo://course/<course>/lesson/<lesson>`, `znamo://lesson/<lesson>` (the course the
  lesson is written in), `znamo://program/<program>`, `znamo://channel/<program>` and
  `znamo://import/<code>` (Import on Home with the code filled in, never importing by
  itself), parsed and resolved in `packages/course/src/app-links.ts`. The schemes are a
  list there (`APP_LINK_SCHEMES`, SLJ-265): the first is the current name's and the one
  new links are written with, and every one of them opens the app. A rename puts its
  scheme first and keeps the old ones, so links already in lessons, messages and QR
  codes keep working; electron-builder's `protocols`, `mobile/app.json`'s `scheme` and
  `seeder/kept-list.mjs` (plain JavaScript, so it repeats the list) need the same list.
  These places must agree, and nothing checks it:
  - **Main keeps every link in one queue** (`electron/app-link-intake.ts`) until the
    window takes it (`window:take-app-links`, told by `window:app-links-waiting`;
    `window.appWindow.takeAppLinks` / `onAppLinksWaiting`): clicked in the window, the
    link that launched the app (an argument on Windows and Linux, `open-url` on
    macOS), or one from a second launch (`second-instance`). So a link that arrives
    before a profile is open (launcher, onboarding) waits for one. Main keeps only a
    plain link (`isAcceptableAppLink`: the scheme, then id characters, no spaces,
    quotes, `?`, `#` or `%`, SLJ-151), and from a second launch's arguments only that
    link: never `--profile=…` or anything else, so a link can't choose the profile.
  - **The window lock** (`electron/window-security.ts`) classifies the scheme as
    `app-link` and adds every such link the window navigates to or opens to that
    queue, never handing it to the system. It and the intake take the schemes from
    `@znamo/course/app-links`.
  - **The system knows the scheme from** electron-builder's `protocols` (macOS
    Info.plist, the Windows installer, the deb/rpm desktop entry) and, in packaged
    builds only, from main at startup (`registerAppLinkScheme`: Windows and macOS, and
    the Linux AppImage's own desktop entry). Never in development, which would point
    links at the development copy of Electron. `scripts/check-packaged.mjs` checks
    that a packaged build receives a launch link and a second launch's link
    (Windows and Linux).
  - **Every BlockNote editor that shows a lesson** passes `blockNoteLinkOptions`
    (`editor-prototype/blocknote-links.ts`): the player, the lesson editor and the
    Markdown conversion. BlockNote's default drops any link that isn't http(s),
    mailto and the like, so an editor without it silently strips `znamo://` links.
    The same file adds the app's schemes to BlockNote's `VALID_LINK_PROTOCOLS`: without it,
    BlockNote's link field (⌘K, the link button, editing a link) turns a
    `znamo://` link into `https://znamo://…`, which opens the browser. Links already
    broken that way are mended when a lesson is read (`repairAppLinks`). After a
    BlockNote upgrade, check that its link field still reads that list
    (`blocknote-links.test.ts` checks the list, the e2e picker test the field).
    The lesson editor writes them with "Link to a lesson" (`/` menu and formatting
    toolbar, `editor-prototype/lesson-link-dialog.tsx`): a lesson of the same course as
    `znamo://lesson/<lesson>`, another course's with its course.
  - **`useAppLinks`** (mounted in `App.tsx` with the tabs) takes them and opens only the
    newest of those that arrived together (`newestAppLink`), dropping a course lookup a
    newer link overtook (SLJ-151). An import link only fills in Import; its code is
    looked up (title and publisher) on the student's click, never on arrival, since
    that contacts peers. It opens them: the lesson, in
    the editor when that course is being edited, a new tab for ⌘-click or a
    middle-click, or the course's page (which says it isn't on this device) when the
    course or lesson is missing. "Copy link" (the lesson player, the explorer, and
    the context menus of courses, programs and channels) copies the full form.
- **Minimum window size: 480 × 400** (`minWidth`/`minHeight` in `main.ts`): enough
  for the title bar's buttons and one tab; the sidebar and side panels are drawers
  there.
- **Narrow windows turn the frame's side parts into drawers** (SLJ-26). Below
  `SIDE_PANELS_INLINE_MIN_WIDTH` (1280px) the editor's panels, and below
  `APP_SIDEBAR_INLINE_MIN_WIDTH` (1024px) the app sidebar, render as sheets that start
  closed (`src/hooks/use-mobile.ts`). A drawer's open state is its own: opening or
  closing it never writes the saved inline state (`explorerPanel`, `versionsPanel`, the
  sidebar's `open`), so widening the window restores the saved layout. A panel closes
  when its `dismissKey` changes (the explorer passes its selection); the app sidebar's
  drawer closes on navigation. Text buttons in the action bar turn icon-only below the
  same 1280px through the `compact` CSS variant (`src/index.css`) — keep its width in
  sync with `SIDE_PANELS_INLINE_MIN_WIDTH`. The main window opens at up to 1440×900
  (capped to the screen) so a first launch starts with everything inline; Electron's
  default 800×600 would start with all three as drawers.
- **The whole frame waits for app state.** `AppFrame` in `src/App.tsx` renders nothing
  until preferences have loaded, so the first thing in `#root` is the page the app starts
  on — the e2e launch helper treats "something mounted in `#root`" as ready.
- **Dark mode.** The frame (`--sidebar`) is darker than the page card (`--background`),
  like Linear; flipping them back would draw a light frame around a dark card.
- **Full screen for writing** (`useImmersiveMode`, `src/lib/use-immersive-mode.ts`; the
  document editor's "Full screen", ⌘⇧F / Ctrl+Shift+F) puts the window in full screen and
  hides the title bar, the app sidebar, the page's toolbars and side panels, and the page
  card's frame (`PagePanel immersive`); the status bar stays. Each of these reads the mode
  itself, so a new piece of frame chrome must too, or it shows in full screen. A side
  panel can stay with `keepsInFullScreen` (the player's course index, SLJ-158), and a
  page can keep its action bar with `keepsActionBarInFullScreen` (the players). Esc
  leaves it (Electron doesn't end a page's full screen on Esc by itself), as does
  closing the editor.

## 10. Everything per person goes through the open profile

Profiles (SLJ-57) switch in the running app: the process and the window stay, and
everything kept per person is closed and reopened from the next profile's folder. Nothing
fails loudly when something misses that, so these rules span files:

- **Paths:** per-person files go under `getProfileDataDir()`
  ([electron/profile-context.ts](../electron/profile-context.ts:1)), read at call time.
  `app.getPath('userData')` is Chromium's shared `browser/` folder, so writing there
  leaks between profiles.
- **Stores and services:** a new electron-store or a long-lived service holding per-person
  state belongs in `openProfileServices` in [electron/main.ts](../electron/main.ts:1). It's
  reached through `profile.<name>` at call time, never captured at startup, and anything
  with timers or worker calls stops in its `close()`. The course-sharing service shows
  how: `stop()`, plus `whileOpen()` around its worker calls.
- **The P2P worker** is stopped and started again on every switch (`stopBareWorker`,
  `spawnBareWorker`), on the new profile's `p2p/` store. The publishing identity is the
  profile's `publisher-identity.znamo-identity`, locked again on every switch; it reaches
  the worker in memory only once its password is given (SLJ-55).
- **The renderer** is reloaded at Home after a switch, so React Query caches and
  component state never carry over. Nothing personal may live in Chromium storage
  (`localStorage`, IndexedDB): every profile shares it.
- **Removing a profile** (SLJ-61) deletes its folder, and so everything kept per person
  must live in it: anything kept elsewhere would outlive the profile. The folder is
  deleted only after the profile is closed and its worker stopped, inside the same
  `switching` chain as a switch.

Checked by `e2e/profiles.e2e.mjs`: a second profile doesn't see the first one's courses and
has its own publisher identity, and switching back finds both again.

## 11. Agents (MCP) reach courses through the same functions as the window

Znamo runs an MCP server for agents on the same computer (SLJ-68,
[electron/mcp-server.ts](../electron/mcp-server.ts:1), tools in
[electron/mcp-tools.ts](../electron/mcp-tools.ts:1)). It is a second way into main,
besides IPC, and the same rules hold:

- **A tool calls the function its IPC handler calls** (`course-paths.ts`,
  `course-registry.ts`, `program-paths.ts`), never the files directly, so validation, the
  draft-only rule and safe writes apply unchanged. A new tool for something the app can
  do reuses that function; a new capability gets its function first.
- **Only authoring.** No tool publishes, shares, touches maintainers or the publishing
  identity, or removes anything: those stay with the person, in the app. Adding one is an
  "Ask first" change. `mcp-tools.test.ts` lists the tools, so a new one is a visible diff.
- **Off by default, per profile**, in Settings → Agents. Its settings (`enabled`, `port`,
  `token`) are in the profile's `mcp.json`, kept by main and not in preferences, which
  the window reads wholesale. It runs only for the open profile and stops on a switch.
- **Only this computer, only with the token:** it listens on `127.0.0.1`, needs
  `Authorization: Bearer <token>`, and refuses requests carrying an `Origin` header
  (web pages) or a `Host` other than `127.0.0.1`/`localhost` with its port (DNS
  rebinding).
- **Simple formats for agents:** a lesson is Markdown (wrapped as one `markdown` block;
  a body with `[znamo-block]` markers passes through), a test is a list of
  `multiple_choice`, `number`, `fill_in`, `punctuation` or `rewrite` questions (`fill_in`
  is the `missing-word` kind: a text with `{{name}}` blanks and each blank's accepted
  answers; `punctuation` is the sentence with its marks, and optionally which marks are
  taken out; `rewrite` is a prompt, an optional sentence to rewrite and every written
  answer that counts as right, SLJ-146; `word_types` is the `word-types` kind: the types
  to mark, each a name and a one-character symbol, and a text marking each word with its
  type's symbol, `word{{s}}` or `(two words){{s}}`, and `everyWord` to let every word be
  clicked, those without a type right left unmarked; a type's name in another language is
  kept like the questions' text). Tests made in the app
  with other kinds read as `{ type, editable: false }`. A question can carry `points`, and
  a test `graded` (SLJ-135); replacing a test's questions keeps whether it's graded, its
  own grade bands, whether it includes the course's other tests (and how many) and its
  mnemonics setting unless the call sets `graded`. A `number` question can give `answers`
  (each a label and a formula) instead of one `answer`: several solutions (SLJ-139). A `region_picker`
  question picks shapes on one of the app's maps (`regionPickerSvgPresets`, by country
  name); the map is copied into the course like the editor's presets. The other three
  can carry an `image` (`file`: a filename `add_image` returned, and `alt`), stored as
  the exercise's media (SLJ-56) with its alt text in the question's language.
  `update_course` also adds languages (`addLanguages`; never removes one, and a new
  language starts with the main language's title and description) and can have a Serbian
  course make one script from the other (`serbianScript`, the written script, as Course
  settings does). It refuses that when the course already makes one, or has the
  would-be-made script written by hand, so no text is ever replaced.
  `update_course` sets the course's tags (by label; a known label keeps its id), questions
  carry tags by label, and the test tools take `settings` (graded, partial credit,
  randomization rules by tag label, a final test's `includeCourseExercises` and
  `exerciseCount`, the start screen, the summary after a graded test, showing the correct
  answer in a practice test); a setting left out
  stays as it was. Section tests
  take a `description` (the per-language one students see). `add_image` copies an image file
  from this computer into the course (`uploadCourseAssetFromBytes`, image types only, at
  most 10 MB) and returns its `image` block for the agent to place in the lesson's blocks.
  `set_lesson_style` (SLJ-258) sets the course's `style` as Course settings → Lesson style
  does: the large first letter, and a font file it copies in (`uploadCourseAssetFromBytes`,
  kind `font`, at most 4 MB) with its name and uses; what's left out stays, and
  `get_course` reports the style.
  A test's questions are written one language per call (`set_lesson_test`,
  `set_section_test_questions`), and the other languages keep their wording for each
  question of the same kind at the same place with lists of the same lengths
  (`keepOtherLanguages`); otherwise that language's text for the question is dropped.
  `update_section_test` renames a section test through the editor's own
  `updateLocalCourseSectionTestMetadata`, which writes every language's title at once, so
  the tool passes the other languages' titles on unchanged.
- **A Serbian course's made script is read-only to agents (SLJ-255):** a course with
  `serbianScript` makes one script from the other on every save, so a write tool given
  the made one (`writableLanguage` in mcp-tools.ts: lesson text and titles, section
  titles, summaries and intros, tests, the course's own title and description) is
  refused with a message naming the script to write and the course's "Words to keep as
  written" list, instead of answering "ok" and losing the change. Reads take either
  script. `get_course` returns `serbianScript` (`written`, `generated`, `keepAsWritten`)
  when the course has one; a course writing both scripts by hand takes writes in either.
- **A welcome on connecting:** the server sends instructions (`MCP_INSTRUCTIONS` in
  mcp-tools.ts) telling the agent to call `get_started` when the teacher first talks to
  it, pass its welcome on and ask how to help. The teacher stays in charge: the agent
  organises, suggests and brings in the teacher's own material, writes lessons or
  questions only when asked, and says what it will change in a course before changing
  it. `get_started` returns that welcome as Markdown in the
  teacher's app language (`agentWelcomeText` in `main-texts.ts`, from the
  `agentWelcome` keys in the locale files, so it's translated and checked like the rest)
  and their own courses. A new capability changes the welcome's copy too.
- **Setup per agent app:** Settings → Agents has a tab per app (Claude Code, Codex,
  Claude Desktop, Cursor, VS Code), each with its command or settings entry built by
  [src/lib/agent-setup.ts](../src/lib/agent-setup.ts:1). Claude Desktop's settings file
  only starts programs, so its entry runs the `mcp-remote` bridge (npm, needs Node.js).
  The apps that can set themselves up (Claude Code, Codex) also get a message to paste
  to them: set up, have the teacher restart them, then call `get_started`. A change to
  the address or token format changes every entry there.
- **After a write, main sends `mcp:changed`** and the window reads courses and programs
  again (`useRefreshOnAgentChanges`), so the open page shows the agent's work.

## 12. The worker's RPC numbers are one file, shared by the worker and its hosts

The Bare worker (`packages/p2p/src/main.cjs`) and whoever starts it talk over `bare-rpc`, where
each request is a number. Those numbers are `packages/p2p/src/protocol.json`: `commands`
(host → worker) and `events` (worker → host). Two hosts start the worker, through the
same client, `packages/p2p/src/worker-client.mjs` (Node, never Bare: start, `request`,
`requestRaw`, events, `stop`):

- the app's main process, `electron/bare-worker.ts`;
- the headless seeder (SLJ-144), `seeder/run.mjs`.

Adding a worker command touches:

1. `packages/p2p/src/protocol.json`: a new number. Never reuse or renumber one: an older worker
   or host may still send it.
2. `packages/p2p/src/main.cjs`: its handler (`req.command === CMD.X`).
3. The host that sends it, for the app a wrapper in `electron/bare-worker.ts` (and
   only then, if the window needs it, the four IPC files of contract 1).

`packages/p2p/src/worker-client.test.mjs` checks that every `CMD.X` / `EVENT.X` in the worker and
in `electron/bare-worker.ts` exists in `protocol.json`, and that no number is used twice.
It also starts the real worker on a local testnet through the client. The phone app
(`mobile/src/lib/worker.ts`) reads its command numbers from `@znamo/p2p/protocol.json` too
(by path, SLJ-187 step 5).

## 13. A teacher's app and their seeders speak one versioned, signed protocol

"My seeders" (SLJ-188): the app (`electron/seeders.ts`) and a paired seeder
(`seeder/requests.mjs`) talk on a `matko-seeder/1` channel (`packages/p2p/src/seeder-link.cjs`)
in the records of `packages/p2p/src/seeder-messages.cjs` (signing and checks, in the worker
and the seeder) and `seeder-replies.cjs` (what signs nothing: pairing codes, results, status;
the app's main process reads these). A teacher's app and their seeder update at different
times, so:

- **Every record carries `type` and `v`.** A request of a type the seeder doesn't know, but
  correctly signed and in order, is answered `ignored`, never refused: new kinds (payments,
  SLJ-189) can be added without breaking an older seeder, or an older app.
- **What a request's signature covers is a fixed byte layout** (`signablePayload`): the
  seeder's key, the Publisher ID, the number, the date, the type and the body as canonical
  JSON. Changing it breaks every request already queued in teachers' profiles; a new layout
  needs a new context string (`matko-seeder-request/2`) and the old one kept.
- **A request's number only goes up per teacher and seeder** (the app's `seq`, the seeder's
  `lastSeq`): requests are signed when queued, possibly days before they're sent, so their
  order is the number's, not the clock's. A pairing starts the numbers at the time in
  milliseconds, so pairing again (after a removal the seeder never heard of, or from another
  computer with the same identity) starts above anything the seeder took before.
- **One request at a time is on its way to a seeder**: the app sends the next when the last
  is answered, and sends one again after a status round without an answer. The seeder
  refuses a number not above the last it took, so with several on their way, a later one
  taken would make a dropped earlier one look replayed. That is also why `replayed`, for a
  request sent again, means the seeder took it the first time (for `pair`: paired).
- **Codes travel as hex**, are stored and shown as z-base-32 (`codeToHex` reads either).

`seeder-messages.test.mjs`, `seeder/requests.test.mjs` and `electron/seeders.test.mjs` cover the
format, the seeder's answers and the app's queue; `e2e/sharing-my-seeders.e2e.mjs` the whole path
between real apps and a real seeder.

## 14. The sharing network's names keep the app's first name

The app was called Matko until SLJ-265. Everything else was renamed to Znamo, but not the
names the P2P code puts on the network, because those names are part of what is shared:

- `matko-public-course-id` and `matko-public-program-id` (`identity-keys.cjs`): every course
  and program code is derived through them, so renaming them changes every code and makes
  "Restore from a file…" find nothing.
- `matko-shared-course-<id>` (`shared-course.cjs`): the drive of a course with several
  maintainers.
- The Protomux protocols and signing contexts: `matko-board/1`, `matko-board-channel`,
  `matko-board-message/1`, `matko-board-moderation/1`, `matko-activity-event/1`,
  `matko-maintainer-join`, `matko-seeder/1`, `matko-seeder-topic/1`,
  `matko-seeder-request/1` and `matko-version-record/1`. Older apps and seeders only understand these.

Each one carries a "permanent network name" comment. A later rename leaves them alone too;
a new version of a protocol gets a new name (`matko-board/2`, as contract 13 says for the
seeder's requests), still with `matko`. Nobody sees these names.

## Third-party extensions (not yet built)

Raised as a "could we do a VSCode-style extension model?" question, not yet designed or
built. The cheapest real entry point is contract 8 above: the exercise-kind registries
are already shaped like an internal plugin system (a fixed `ExerciseKindRuntime` /
`ExerciseKindEditor` interface, dispatched by kind rather than hand-written
`if`/`else`), so the first extension point worth building is letting a kind be
registered from outside the app bundle instead of only from a file compiled into it —
**not** a general VSCode-style contribution-point API surface (commands, views,
languages, ...) across the whole app.

The blocking design question is trust, not mechanism: `ExerciseKindRuntime` is
explicitly meant to be safe to import from Electron main (contract 8 again — "pure, no
React, no filesystem"), and `ExerciseKindEditor` renders directly into the app's own
renderer process with no sandboxing today. A third-party kind is arbitrary code
running with at least renderer-level trust, which is a materially bigger surface than
the one deliberate exception to "no untrusted content execution" that already exists
(`region-picker-canvas.tsx`'s DOMPurify-sanitized inline SVG, see the CLAUDE.md rough
edges list) — and it gets more important once P2P course import
([pear-integration-notes.md](pear-integration-notes.md:1)) means a course (and
conceivably the extension it depends on) can arrive from a peer instead of a local
install. Any real design here needs to answer where an extension actually runs
(sandboxed renderer context? a separate process, mirroring VSCode's Extension Host?)
and what it's allowed to touch (just its own exercise kind's grading/UI, or course
files, or more) before any loader code gets written.

## Not yet contracts

The Pear/Bare boundaries (worker spawn argv order, FramedStream pipe strings, the
`package.json#imports` map for Bare builtins) do not exist in this repo yet. The
verified upstream facts are recorded in
[pear-integration-notes.md](pear-integration-notes.md:1); move them here as they become
real code.

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run `npm run check` (typecheck and the tokens check) before declaring any task done.

## Design system

Same rules as the desktop (docs/working-conventions.md), in React Native:

- **Primitives first.** `src/components/ui/` holds the app's building blocks (Text, Button, Card,
  ListGroup/ListRow, Badge, Progress, Alert, ChoiceCard, Input, EmptyState, Glyph, Viewfinder, Spinner,
  Picture, the column-sum cells and boxes (ColumnCell, ColumnBox, ColumnRule), the marked-word
  passage (WordPassage, MarkableWord, WordTypeChip), and the screen
  frame: Screen, TabHeader/StackHeader, the tab bar's options), named and varied like the
  desktop's `src/components/ui/`. The UI kit screen (`src/app/ui-kit.tsx`, from Learn's "UI kit"
  button in development builds) shows every one of them.
- **Visual styling lives only in `ui`.** Colours, borders, radius, shadows and type are set there,
  as variants (`variant`, `size`, `tone` props). Screens and feature components only lay out:
  `flex`, `gap`, padding, margins, sizes. Need a new look? Add a variant to the primitive.
- **Tokens come from the desktop theme.** `src/theme/tokens.generated.ts` is written from
  `../src/index.css` by `npm run tokens`; never edit it by hand. `npm run check:tokens` fails when
  the desktop theme changed and the file wasn't regenerated. Spacing, radius and touch-target sizes
  are in `src/theme/theme.ts`.
- **Styles per theme** come from `createStyles` (`src/theme/create-styles.ts`), so a primitive
  follows the phone's light/dark setting once app.json allows dark.
- **Touch targets are at least 44pt** (`control` in theme.ts); `sm` (36pt) only inside a row or
  card tall enough around it.
- **Text is always a `Text` from `ui`** with a `variant` (title, heading, body, lesson, caption,
  eyebrow): React Native doesn't inherit type from a parent.
- **Screens keep clear of the status bar and gesture bar** through `Screen`, which takes the
  system's insets (react-native-safe-area-context). Don't pad for them by hand.
- **No words in screens.** Every string goes through i18next (`useTranslation`, `t("mobile.…")`)
  from the shared locale files, `../packages/locales/src/*.json`, under their top-level
  `mobile` key, in every language (`npm run check:i18n` at the repo root). The phone uses only
  `mobile.*` keys, the desktop never does (contract 3 in docs/contracts.md). No plural keys:
  write counts as "Lessons: {{count}}". The language follows the phone's (`src/lib/i18n.ts`).
- **Icons** are drawn stand-ins (`Glyph`) until the app has an icon set.
- Imports use `@/` for `src/` (tsconfig `paths`, which Expo's Metro reads).

`npm run check` (typecheck + tokens) is the mobile app's gate.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- This app's routes: `(tabs)/` holds Learn (`index`), Programs and Channels; `import` (opened by
  the Import button on every tab; scans a QR code with expo-camera, or takes a pasted code) and
  `import/[code]` (a tapped `znamo://import/<code>` link, the code filled in, never imported by
  itself), `course/[courseId]`, `course/[courseId]/[sectionId]/[lessonId]` and
  `course/[courseId]/test/[sectionId]/[testId]` (a lesson's or a section's test) sit on
  the root stack. Every screen draws its own header, so the navigators' headers are off.
- Data comes from `src/lib`: `worker.ts` (the desktop's P2P worker through Bare Kit, started once
  in the root layout) and `courses.ts` (imported courses read through @matko/course's
  shared course reader, over `course-files.ts`, the phone's CourseFiles). Tests run through
  `test-run.ts`: @matko/course picks the questions and checks the answers, as on the desktop;
  `phoneCanShow` lists the question kinds the phone has an input for
  (`src/components/exercises/`), and the rest are left out of a run and counted on its start
  screen.

## Shared packages (SLJ-187)

The phone uses the repo's shared packages **by path**, not as an npm workspace member: mobile/
keeps its own install and lockfile. tsconfig `paths` map `@matko/course/*`, `@matko/locales`
and `@matko/p2p/*` to `../packages/*/src`, and `metro.config.js` watches those folders. Use
them rather than copying desktop logic: course types, reading and ordering, share codes and
links (`@matko/course/app-links`), a code's look-up (`@matko/course/found-code`), the worker's
command numbers (`@matko/p2p/protocol.json`) and the words (`@matko/locales`). What the phone
imports from them must stay free of Node, DOM and React and of runtime dependencies; if a
package ever needs one, the phone has to join the workspace properly first.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

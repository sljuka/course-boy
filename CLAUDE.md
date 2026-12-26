# CLAUDE.md

Znamo is a **course sharing app** — an Electron desktop app for authoring, taking and
sharing courses — not just a local course player. Courses live on disk today; the
architecture is being taken peer-to-peer. Written to be maintained by outside
contributors after open sourcing, so favour clarity and explicitness over cleverness.

Stack: Electron 44 + Vite 5 + React 19 + TypeScript, Tailwind 4 with shadcn/base-ui
primitives, TanStack Query, i18next, `electron-store` for preferences, course packages as
files on disk.

## Commands

```sh
npm run dev          # Vite + Electron in development
npm run check        # typecheck + lint + test + i18n parity — the gate
npm run typecheck    # tsc --noEmit
npm run lint         # eslint, --max-warnings 0 (includes shadcn/no-restyle — see below)
npm test             # vitest run
npm run check:i18n   # locale key parity against en.json
npm run check:e2e    # vite build + real Electron app driven by Playwright (~1 min)
npm run check:packaged # electron-builder --dir (unsigned, unpublished) + checks the packaged app
npm run build        # tsc + vite build + electron-builder
```

`npm run check` is the definition of done for a change. It passes on a clean tree — if it
fails, that is your change.

`check:e2e` is deliberately **not** part of `check` (it needs a build and launches a real
app). Run it when you touch `electron/`, the preload bridge, onboarding, or i18n wiring.

`check:packaged` (~1 min) builds an unpacked, unsigned app into `release/` — a local
build, not a release — and checks what only packaging can break: files the app reads from
its own folder (`packages/p2p/src/`, `courses/`, `presets/`), asar staying off, and the Bare worker
starting outside the repo, and Electron's fuses (below). Run it when you touch
`electron-builder.json5`, dependencies, the worker, or anything read from `APP_ROOT`.

Release builds have Electron's **fuses** set (`electronFuses` in `electron-builder.json5`,
SLJ-152): the packaged program ignores `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` and
`--inspect`, so nothing can run its own code as Znamo through them. Development is
unaffected. Playwright normally drives Electron through `--inspect`, so the packaged
check connects over Chromium's DevTools port instead (`launchApp({ packagedExecutable })`),
with a `page` but no `app`. Since Electron 43 its program isn't downloaded at
`npm install` but on first use (`require('electron')`, which `e2e/launch.mjs` calls).

Release builds come from `.github/workflows/release.yml`, never from a laptop: it builds on
one runner per OS (macOS arm64 and x64, Windows x64, Linux x64), because the Bare worker's
runtime binary is installed per platform by npm and a cross-built package ships the wrong
one. Day-to-day work goes to `develop` (checked in CI, never released); merging `develop`
into `main` is what releases, so commit to `develop`, not `main`, and after a release bring
the release commit back with `git merge main` on `develop`.

Versions are automatic: every push to `main` is checked, and one that holds a `feat`
or `fix` is released by semantic-release (`.releaserc.json`), which sets the version in
`package.json`, writes `CHANGELOG.md`, commits `chore(release): x.y.z`, tags `vx.y.z` and
creates a *draft* GitHub Release, to which the builds attach the installers. Don't set
versions or push tags by hand. The headless seeder's Docker image (`seeder/Dockerfile`,
SLJ-194) is built natively per architecture (amd64, arm64) on every push, with the
seeder's e2e run against the container, and a release pushes it to GHCR
(`ghcr.io/<owner>/znamo-seeder:<version>` and `:latest`): the one publishing step that
isn't a draft. "Run workflow" only builds (its files are downloads on the
run for 7 days). Linux ships as an AppImage, a deb and an rpm (Fedora). Builds are
unsigned for now (SLJ-34).

Commit messages follow Conventional Commits (`feat(scope): …`, `fix: …`, `docs: …`), since
the version comes from them: `feat` → minor, `fix`/`perf` → patch, `BREAKING CHANGE` →
major; `docs`, `test`, `build`, `ci`, `refactor`, `chore` release nothing. commitlint
(`commitlint.config.mjs`) checks them in a commit-msg hook, installed by `npm install`
(simple-git-hooks), and again in CI for every pushed commit.

`dependencies` holds only what loads from `node_modules` at runtime — the Bare worker's
imports and `bare-runtime` — because electron-builder ships every one of them. Anything Vite
bundles (all renderer libraries, and main-process ones like `electron-store`) is a
`devDependency`.

## Verifying in the real app

`npm run check` cannot verify the IPC contract — see contract 1 in
[docs/contracts.md](docs/contracts.md:1). Two ways to exercise the running app:

- **Interactive:** the `run-desktop` skill
  ([.claude/skills/run-desktop/SKILL.md](.claude/skills/run-desktop/SKILL.md:1)) — a REPL
  that launches Electron and gives you `ui` / `hit` / `fill` / `ipc` / `ss` against an
  isolated userData directory.
- **Automated:** `e2e/app.e2e.mjs` via `npm run check:e2e`. Sharing between app
  instances is `e2e/sharing-*.e2e.mjs`, one file per area (restarts and updates,
  restore, password, programs, maintainers, boards, activity, the seeder, signed versions): teachers and students as separate
  instances, each file on its own local DHT testnet (`ZNAMO_DHT_BOOTSTRAP`, set up by
  `e2e/sharing-suite.mjs`), never the public network. Run just the file for the area you
  touched, e.g. `npx vitest run --config vitest.config.e2e.mjs e2e/sharing-programs.e2e.mjs`.

`e2e/memory.e2e.mjs` goes round the course page, its timeline, lessons, the editor and
Home many times and fails if the window keeps memory, page elements or listeners; it
prints what it measured. For a closer look: `ZNAMO_MEMORY_ROUNDS=20` (more rounds) and
`ZNAMO_MEMORY_SNAPSHOTS=<folder>` (heap snapshots from before and after, to compare in
DevTools → Memory).

Both share `e2e/launch.mjs`, so the REPL and the assertions behave identically. Prefer
adding a case to the e2e suite over one-off manual checking.

When an e2e test fails, `e2e/failures.mjs` saves what each open window showed (screenshot,
route, visible text, console errors) under `/tmp/znamo-e2e-failures/<file>/` and prints the
path: read it before rerunning, especially for a failure that comes and goes. A test app
keeps the display awake while it runs, but on macOS the full-screen test still fails if the
display was already off when the run started.

## Read before editing

- [docs/contracts.md](docs/contracts.md:1) — **read this before touching `electron/`,
  `src/lib/i18n.ts`, `packages/locales/`, `packages/course/`, or the course package format.** Cross-file invariants
  where editing one side breaks the other silently. Most important: adding an IPC method
  is a four-file change, and `npm run typecheck` cannot catch getting it wrong.
- [docs/working-conventions.md](docs/working-conventions.md:1) — UI and component
  conventions. Design system first, composition over monoliths.
- [docs/persistence-notes.md](docs/persistence-notes.md:1) — read when making decisions
  about draft storage, publishing, local state, or sharing architecture.
- [docs/pear-integration-notes.md](docs/pear-integration-notes.md:1) — the planned
  peer-to-peer work. Phases 0–9 are built: `electron/bare-worker.ts` +
  `packages/p2p/src/main.cjs` spawn a Bare worker over `bare-rpc`, mirror a course's *published
  version* (see [docs/persistence-notes.md](docs/persistence-notes.md:1)) into a
  Hyperdrive (`publishCourse`, each course signed by its own key derived from the
  publisher identity), can find a real peer and replicate a published course over Hyperswarm
  (`importCourse` — discovers the real course id from the fetched manifest, lands it as
  a root-only published course like the bundled seed, and keeps seeding for as long as
  the worker runs), and can gate a course to only vetted peers via a second Corestore
  plus `blind-pairing` invites (`publishGatedCourse` / `createInvite` / `redeemInvite`,
  driver-only for now). Publish is the share action (SLJ-38): publishing a version puts
  it online (unlisted, reachable only with the course's code, which never changes across
  versions), and `electron/course-sharing.ts` reshares published courses and follows
  imported ones at every startup. The code shows in the Publish confirmation and under
  "Share" (course editor and course page). Students can pass an imported course on from
  its page with the same code, unless it was shared only with chosen students (`gated`).
  The first Publish sets up the **publishing identity** (one password, one file; SLJ-55):
  a wizard creates it, locked with the teacher's password in
  `publisher-identity.znamo-identity` in the profile, which is also the backup (Settings →
  Publishing → "Open identity file"). The profile asks for the password when it opens;
  unlocked, the identity goes to the worker in memory only, and the worker's store holds
  no secret. Each course's code comes from a public id derived from the identity and its
  publish number, so on a new computer "Restore from a file…" (Settings → Sharing) finds
  the courses (and then the programs) among students from the identity alone (SLJ-54). "Import course" on Home takes a code,
  finds what it is first (title, publisher, contents, size, within download limits; SLJ-153),
  and the download runs in the background under Home's Downloading group (SLJ-43, SLJ-49).
  A program (an ordered set of courses, SLJ-32) is published the same way with its own
  code, imported through the same box, and followed: students get its changes on their
  own (`electron/program-sharing.ts`).
  Closing the window can keep sharing running in the background, with a menu bar icon
  (SLJ-129, `electron/background.ts`): asked once, saved per profile, macOS and Windows.
  A channel (SLJ-31) is stored and shared as a program marked `kind: "channel"`: one
  per profile (My channel), listing the courses its teacher shows on it
  (`electron/channels.ts`); a listed course's `source.json` names the channel.
  A course can have a board (SLJ-149): short messages on its page between students and
  the teacher, off until the teacher turns it on, carried between devices on a Protomux
  channel of its own (`packages/p2p/src/board-sync.cjs`) and moderated with a list signed by the
  course's key (`electron/course-boards.ts`, `window.boards`). Not yet for courses with
  several maintainers. On the same channel travels course activity (SLJ-168): students'
  devices tell the teacher, without names, about how many imported, started and
  finished a course (`electron/course-activity.ts`, `window.activity`).
  Agents on the same computer (Claude Code, Claude Desktop, …) can make courses and
  programs over MCP (SLJ-68, `electron/mcp-server.ts` + `electron/mcp-tools.ts`): off until
  turned on in Settings → Agents, localhost with a token, authoring only (no publishing,
  sharing, identity or removing). See contract 11 in docs/contracts.md.
  The built-in course is a published course too (SLJ-115): the app ships a snapshot and
  `courses/bundled.json` holds its code, and the maintainer updates it with
  `scripts/built-in-course.mjs` (adopt, publish, snapshot).
  The headless seeder (SLJ-144, `seeder/`; packaging and Umbrel in SLJ-194) runs the same
  worker without Electron and keeps courses online while their teacher's computer is off; it and
  `electron/bare-worker.ts` start the worker through one client
  (`packages/p2p/src/worker-client.mjs`) and share its RPC numbers (`packages/p2p/src/protocol.json`,
  contract 12 in docs/contracts.md).
  A teacher pairs their own seeder with the app once (Settings → My seeders, SLJ-188,
  `electron/seeders.ts`; the seeder's page or `pair` gives a one-time code), and from then on
  every Publish asks it to keep the course, program or channel. The requests are signed with
  the publishing identity in the worker and queued in the profile until the seeder is online;
  the seeder records who asked for each code and its admin can remove any (contract 13).
  A course can have several maintainers (SLJ-11): its drive is signed by their keys
  together (`hyper-multisig`), and a version goes online only when more than half of
  them approve it (`electron/maintainers.ts`, `packages/p2p/src/shared-course.cjs`,
  `packages/p2p/src/maintainers.cjs`). Students follow a course that moved to a shared code on
  their own, also when its maintainers or rule change later (another move, SLJ-70).
  `source.json` in the drive records where a course is shared from, and is signed with the
  publishing identity at Publish, so students' apps can confirm the publisher (SLJ-18,
  `packages/p2p/src/version-record.cjs`). Students are offered newer versions of imported
  courses and apply them from the course page (SLJ-39); imported courses keep previous versions as `versions/<v>/` +
  `release.json`, and the student can go back (SLJ-40). No `pear-runtime`, no OTA
  updates of the app itself.

The app was called **Matko** until SLJ-265: the sharing network's names still say `matko-…`
(course codes depend on them) and never change, not even in a later rename. See contract 14
in docs/contracts.md. Links are a list of schemes for the same reason (`APP_LINK_SCHEMES`).

## Words in the UI

Two terms for the publisher, kept apart (SLJ-67):

- **Publishing identity**: the secret part, the identity file plus its password, which
  signs everything published. Described as proof that it's you, never to be shared.
- **Publisher ID**: the public part (its public key). Described as "like an email
  address: share it freely". Others use it to invite you to maintain a course.

- **Channel**: a publisher's home (SLJ-31), with a name, description, logo and banner,
  the courses they chose to show on it and their programs. Students open it from a
  course and follow it. Its name is what their courses carry, shown with the Publisher
  ID: "Ana (4y9dgb89…)", since a course alone can claim anything; the channel listing
  the course back is what makes it true. The identity setup asks for the channel's name
  (the nickname to start with, and it says the nickname is fine).

Not "private/public id", and none of these in user-facing copy: key, public key, private
key, signature (outside the identity explainer), multisig, quorum, maintainer key,
mailbox. Say "maintainers" and "who must approve" instead.

## Profiles

Each person on a computer has a profile (SLJ-57): `<data folder>/profiles/<slug>-<16 chars>/`
holds everything the app keeps for them (courses, the P2P stores, preferences, sharing
state, their progress through courses, their programs). Code that stores something per person gets its folder from `getProfileDataDir()`
([electron/profile-context.ts](electron/profile-context.ts:1)), never from
`app.getPath('userData')`, which is Chromium's own folder (`browser/`), shared by every
profile.

- **Startup:** main calls `initProfiles()` first. It opens `--profile=<id>`, else the only
  profile, else the launcher (the first-run name screen or the picker), which has no
  courses, worker or sharing.
- **Switching** happens in the running app (`switchProfile` in `main.ts`). It closes the
  profile's stores and services (`openProfileServices`), stops the P2P worker, opens the
  next profile's, starts its worker, and reloads the window at Home.
- **Removing** (Settings → Profile, SLJ-61; `removeCurrentProfile` in `main.ts`) checks the
  publishing identity's password (if there is one), closes the profile like a switch to
  the launcher, and only then deletes its folder (`removeProfile` in `profiles.ts`).
- **So nothing personal may live in Chromium storage** (`localStorage`, IndexedDB): every
  profile would see it.
- **Tests** run in the fixture profile `e2e-0000000000000000` (`e2e/launch.mjs`).
  `--user-data-dir` sets the data folder that holds the profiles.

## Architecture rules

- **Process boundaries.** The renderer owns UI only — no filesystem, no network, no node
  built-ins. `electron/main.ts` owns files, course packages and preferences. When the Bare
  worker lands it will own everything peer-to-peer; the renderer must never reach past its
  bridge.
- **Filesystem is canonical for course content; the local database is canonical for
  user/app state.** Do not create a second representation of a course. See
  persistence-notes.
- **Course packages are portable.** Avoid coupling core course behaviour to device-local
  assumptions — the package format is the future sharing unit.
- **Writes must be safe:** write to a temp file, validate, replace atomically. Never
  partially overwrite a draft in place.
- **Shared course logic lives in `packages/course` (`@znamo/course`, SLJ-187).** The
  repo is an npm workspace (`packages/*`). The course package types, ordering, progress,
  versioning, lesson block markers, exercise kinds, sharing codes and the language list
  are imported as `@znamo/course/<file>` by the desktop app, the main process, the phone
  app and (later) the seeder. The phone (`mobile/`) isn't a workspace member: it keeps its
  own install and uses `@znamo/course`, `@znamo/locales` and `@znamo/p2p` by path (tsconfig
  `paths` plus `watchFolders` in `mobile/metro.config.js`; SLJ-187 step 5). It runs anywhere: no Node, Electron, React, DOM or `@/`
  imports, and relative imports without their file extension, which
  Metro on the phone needs (both enforced in `eslint.config.mjs`; `npx eslint --fix` drops
  an extension). Desktop-only helpers stay in `src/lib`.
  Reading a course from disk is there too (`course-reader.ts`), through `CourseFiles`
  (list a folder, read a text file), which each app implements for its own file system
  (`electron/node-course-files.ts`); `course-reader.contract.ts` is the test every
  implementation must pass.
- **The Bare worker lives in `packages/p2p` (`@znamo/p2p`, SLJ-187).** Its files
  (`packages/p2p/src/`: `main.cjs`, the sharing modules, `protocol.json`,
  `worker-client.mjs`) run in Bare on the desktop, in the seeder and, bundled by bare-pack,
  on the phone. The packaged app ships the folder as files (`electron-builder.json5`
  `files`), and the seeder's image copies it, so its runtime imports stay in the root
  `dependencies`. Electron, e2e and scripts import it as `@znamo/p2p/<file>`; the seeder
  by relative path, since its image has no workspace links.
- **The words live in `packages/locales` (`@znamo/locales`, SLJ-187)**: one JSON file per
  language (`en.json` is the source), shared by the apps, with `check:i18n` beside them.
  The apps stay where they are (the desktop at the root, `mobile/`, `seeder/`): moving
  them into `apps/` was considered in SLJ-187 and skipped as not worth the packaging risk.
- **Design-system tiers.** `src/components/ui` is the bottom layer and may not import
  feature components or pages (enforced by `no-restricted-imports` in
  `eslint.config.mjs`). Visual styling — backgrounds, borders, shadows, radius,
  typography — belongs there, expressed as `cva` variants. Outside `ui`, styling should
  be layout/spacing-only (`flex`, `grid`, `gap`, sizing, padding) — enforced for real by
  `shadcn/no-restyle` in `eslint.config.mjs` (see its `contracts` array for which
  components' slots are allowed which additional categories, and why).
- **No user-facing strings in components.** All copy goes through i18next with a key in
  `packages/locales/src/en.json`, mirrored into every other locale.

## Working in parallel (several Claude sessions)

Usually one session works at a time. A second one runs only on an issue that doesn't
overlap the first: different folders, and no shared file both need to change.

- **One issue per session, in its own worktree.** Start with "start a worktree for
  SLJ-<n>" (or `claude --worktree`): its own checkout and branch under `.claude/worktrees/`,
  which lint and tests skip. The main folder stays on `develop` for the maintainer (running
  the app, Metro). The Linear issue is the spec; moving it to In Progress claims it.
- **Say up front which shared files the issue needs:** the locale files
  (`packages/locales/src/`), `package.json` and lockfiles, `packages/p2p/src/protocol.json`,
  `docs/contracts.md`, this file. If two sessions need the same one, agree who goes first.
- **Sessions talk to each other directly.** `ListAgents` shows the others on this computer
  by name ("matko (6)"); `SendMessage` reaches them. A peer's message is information, not
  the maintainer's approval.
- **Pushing to `develop`:** message the others "pushing develop now", then
  `git pull --rebase`, run the checks again, push, and say which commits went up. Never
  force-push `develop`. Bigger or riskier changes (the course package format, IPC, P2P
  messages, build and release) go up as a PR into `develop` instead, for review.
- **Record what's decided in the issue** (its Decisions section), and add a short comment
  with the commits at each milestone. "Ask first" items wait for the maintainer.

## Boundaries

You are assisting the maintainer, not substituting for them. When a task seems to require
an exception to something here, stop and surface the conflict rather than working around
it.

- ✅ **Always** run `npm run check` before reporting a change complete.
- ✅ **Always** update these docs when a change makes a descriptive statement in them
  false, and say so in your summary. Never rewrite a rule to legalise your own change.
- ⚠️ **Ask first:** new dependencies; Electron or build-tool changes; anything touching
  the course package format on disk (users already have course directories in the current
  layout); changes to the IPC surface.
- 🚫 **Never** run deployment or publishing commands — `pear stage`, `pear provision`,
  `pear multisig`, `pear seed`, `pear touch`, `electron-builder` releases, or pushing
  tags — unless explicitly asked for exactly that in this session.
- 🚫 **Never** enable `asar` once the Bare worker exists (it breaks worker spawning), and
  never commit keys or secrets.

## Known rough edges

Not blockers, but do not mistake them for patterns to copy:

- `electron/main.ts` redeclares `Category` / `UserRole` / `UserPreferences` locally instead
  of importing from `src/lib/preferences.ts`.
- `src/components/ui/sidebar.tsx` (~720 LOC) and `combobox.tsx` are far past the ~150 LOC
  guideline in working-conventions. They are vendored primitives; leave them unless the
  task is specifically to split them.
- **An exercise's `tags` are silently dropped at save time if they aren't registered in
  the course's `descriptiveTags`.** `buildDraftEditorSnapshot` in `draft-detail-page.tsx`
  filters every exercise's `tagIds`/blueprint rule down to tags present in the course's
  own descriptive-tag list before persisting — a tag set via a direct
  `window.courses.saveLessonTest`/`updateDraftMetadata` IPC call (bypassing the "Add tag"
  combobox, which registers new tags into `descriptiveTags` as a side effect) will pass
  the UI's own validation (which only checks `exercise.tagIds.length`, not
  cross-registration) yet still fail the backend's `hasValidTags` guard on save, since the
  tag gets stripped to `[]` first. Not a bug — it's what keeps an exercise from
  referencing a tag that doesn't exist — but it is easy to misdiagnose as a save-pipeline
  bug when constructing test fixtures or IPC calls by hand instead of going through the
  real tag-picker UI.
- **Hardcoded English literals slip past `check:i18n`**, which only compares key parity
  between locale files. The vendored `SidebarTrigger`/`SidebarRail` in
  `src/components/ui/sidebar.tsx` still contain a literal "Toggle Sidebar" but are no
  longer rendered (the toggle moved to the window title bar); `e2e/app.e2e.mjs` asserts
  the string never reappears on screen. Several remain in the `*-prototype`
  components (e.g. the explorer's "Test" node label). An `i18next/no-literal-string`
  eslint rule would catch the whole class.
- The `region-picker` exercise kind (`src/components/region-picker-canvas.tsx`) renders
  an uploaded SVG's raw markup inline via `dangerouslySetInnerHTML`, so individual
  shapes can be clicked: the one place course content becomes markup. It's sanitized
  with `DOMPurify` (SVG profile, plus a hook stripping non-fragment/non-`data:`
  `href`/`xlink:href` values) immediately before every render. Two backstops stand
  behind it. The window is locked (SLJ-48, `electron/window-security.ts`): it only
  ever shows the app, outside links open in the system browser, new windows and
  `<webview>` are refused, and permissions are denied except clipboard write and
  fullscreen, so a hostile link can't load an outside page with the preload's bridges
  (`znamo://` links to course content, SLJ-60, are handed to the app; contract 9 in
  docs/contracts.md). And the built window has a Content-Security-Policy (SLJ-154,
  `contentSecurityPolicy` in `vite.config.ts`): scripts only from the app's own files
  and index.html's inline theme script by its hash, no `eval`; styles may be inline;
  course media over `znamo-asset:`. It's added at build time only (Vite's dev server
  needs inline scripts), so Electron's CSP warning still shows in `npm run dev`. A new
  resource type or origin needs a line in that policy: `e2e/app.e2e.mjs` fails on any
  refusal.
- The `*-prototype` components (`editor-prototype`, `course-structure-prototype`,
  `test-editor-prototype`) are exploratory and hold most of the styling violations.

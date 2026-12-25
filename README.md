# Znamo

**Znamo is a local-first course making, sharing and taking app, built in a way so that learning can never be offline**

*Znamo* (said "ZNAH-mo") is Serbian for "we know": what one of us knows, we can all learn.

Znamo is designed to work without a cloud account or a central course-hosting service: course files live on your device, and teachers can share them directly with students over a peer-to-peer network, pen drives or on paper.

Znamo gives teachers a practical way to create and share learning materials while giving students a simple way to use them, online or offline. It aims to make knowledge easier to create, carry, print, and pass from person to person, with control kept in the hands of the people who teach and learn.

## Local first

Course content is made from Markdown files for written material, JSON for structured course data, and assets like videos, images and files. These files define a course's sections, lessons, and tests. Keeping the content in readable, ordinary formats makes courses easier to inspect, preserve, and move between devices. Courses don't contain any code, to avoid XSS attacks.

Znamo is a desktop app for macOS, Windows and Linux, with an early Android app for students. It is not intended to run in a browser: Znamo's peer-to-peer networking uses the [Bare](https://github.com/holepunchto/bare) runtime, which needs UDP sockets that browsers don't expose.

## Open course standard

A course is organized into sections, and each section holds lessons and tests. A lesson is a document a teacher (or group of teachers) writes for students to read, watch and listen to; a test is a set of exercises a student answers and gets graded on.

Nothing about the format is proprietary. Because a course package is just files on disk, it survives the app that made it, and — since it's not a binary blob — it can be consumed by other apps or services too.

Video, images and other static assets are packaged inside the course's own folder alongside its lessons and tests — a course never references an asset that lives outside it. That's what keeps a course a single, self-contained unit that can be copied, handed off, or shared on the peer network as one thing.

## Creation experience

Lessons are written in a block-based document editor: headings, formatted text, images, video, and audio can all live in the same document. A lesson can also embed an exercise directly inline, so a teacher can ask a question in the middle of the material instead of only at the end in a separate test. The same document is shown to students in a read-only view, so a lesson looks and behaves the same whether you're writing it or taking it.

Tests are made up of exercises. The exercise types today:

- **Numbers:** `numeric template` (a story with variables and a formula) and `column arithmetic` (written addition and subtraction, digit by digit, with carries).
- **Words:** `multiple choice`, `missing words` (fill in the blank), `word types` (marking words by type, e.g. nouns and verbs), `punctuation` (putting the marks back into a sentence), `rewrite` (the student writes a sentence, checked against the answers the teacher gives), `put in order`, `match pairs` and `sort into groups`.
- **Pictures and sound:** `find in picture`, and `listen and choose` (the student hears a word and picks the matching picture or text).
- **Diagrams:** `region picker`, `region marker` and `region label`, good for geography: countries, continents, marking regions on a map. The diagrams behind these are SVG files; Znamo ships maps of Europe and Africa drawn from [Natural Earth](https://www.naturalearthdata.com/), and a teacher can upload their own.

Text in exercises can be read aloud with the computer's voices.

Tests have randomization baked in. In template exercises, variables can take a different value every time a test is started — a teacher defines constraints per variable (min/max, odd/even), and a random value satisfying them is drawn each run. Exercises within a test can also be tagged (e.g. easy/medium/hard); a teacher defines that a test consists of, say, 3 easy, 2 medium and 2 hard exercises, and each attempt draws randomly from the pool for each tag.

Exercise types — and potentially other parts of the app — are planned to be extendable through third-party plugins in the future, similar to how editors like VS Code support extensions.

## Print-friendly

The same lesson and test that render on screen also have a print layout, so paper is a first-class way to take a course — not an afterthought. No device and no network are required to use a printed course; a teacher can author on Znamo and hand out paper without either side needing the app again.

## Ownership & control

A course's publishing key doesn't have to belong to one person. A course can have several maintainers, and a new version goes online only when more than half of them approve it (m-of-n multisig over the course's drive, with [hyper-multisig](https://github.com/holepunchto/hyper-multisig)). So an individual teacher can own a course outright, or a school can require several staff members to agree before a new version goes out. Students follow a course that moves to shared maintainers on their own.

## AI agents for teachers

Course authoring is exposed as MCP tools, so a teacher can build a course from Claude, or any other MCP client on the same computer, not only Znamo's own editor: courses, sections, lessons, tests and programs. It's off until the teacher turns it on in Settings → Agents, listens on the computer only, with a token, and covers authoring only: an agent can't publish, share, remove anything or touch the publishing identity.

The plan (roadmap) is for an agent to read a lesson's content and suggest exercises to pair with it, and to recommend how to structure a new course — how many sections, what exercise types fit the subject — instead of a teacher starting from a blank editor every time.

## AI companion for students (Roadmap)

A student would be able to talk with an agent through a plain text interface, or interact with an animated mascot instead — the same agent that helps teachers author courses, offering a hint on a stuck question, a short explanation of why an answer was marked wrong, encouragement to keep going.

The same agent would also help figure out what to learn next — from a stated goal (say "electrical engineering" and get a path through the math, physics, and electronics courses it builds on), an existing hobby (3D printing, composting, and the like), or a course already underway (pointing to other courses that would fill a gap or go deeper on the topic).

The animated mascot is planned as a 3D character built with react-three-fiber (see wawa-sensei's [tutorial](https://youtu.be/2W_VR92Pqgs?si=644IrANWVlb-ZFJn)), similar in spirit to Brilliant's mascot. It could be gamified — unlocking new characters by finishing a course or stringing together a run of correct answers.

## Peer-to-peer sharing

Peer-to-peer sharing is built around Bare workers and holepunching. A teacher can share a course as a QR code in a classroom or online; students scan it to download the course directly from peers and then take it within the app. Courses can also move on pen drives — passed around, or (only half in jest) strapped to a messenger pigeon or drone for remote or hostile terrain.

When students import a course, their devices can keep sharing its files with other peers while the app is running, so the network is supported by the people using it rather than a central hosting provider. Closing the window can keep sharing running in the background, from a menu bar icon.

A teacher's computer doesn't have to stay on: the headless seeder (`seeder/`) runs the same peer-to-peer worker without the app, on a home server, a Raspberry Pi or a small VPS, as a Docker image or an [Umbrel](https://umbrel.com/) app, and keeps courses online. Blinded seedboxes, which keep courses online without being able to read them, are on the roadmap.

What else travels over the network:

- **Programs:** an ordered set of courses, shared with its own code; students get its changes on their own.
- **Channels:** a teacher's home, with a name, description, logo and banner, the courses they show on it and their programs. Students open it from a course and follow it.
- **Boards:** short messages on a course's page between students and the teacher, off until the teacher turns them on, and moderated by the teacher.
- **Course activity:** students' devices tell the teacher, without names, how many imported, started and finished a course.
- **Updates:** students are offered newer versions of a course and apply them from its page; earlier versions are kept, and a student can go back.

A course can also be gated to a set of vetted peers, so only people a teacher has explicitly invited can import it. And a teacher's publishing identity is one password-locked file: on a new computer, "Restore from a file" finds their courses and programs among their students.

## Version control

A course is edited as a draft, and a teacher explicitly cuts a version (using semver) when it's ready to go out. Sharing on the peer-to-peer network always points at a specific version, not a moving draft.

1. **Draft** — edit sections, lessons, and tests freely.
2. **Cut a version** — snapshot the draft as something shareable.
3. **Publish** — put a version online. It's unlisted: students reach it with the course's code, which stays the same across versions.
4. **Revert** — bring an older version back into the draft.

## Mobile & desktop

Znamo runs as a desktop app (Electron), with the full authoring and peer-to-peer experience. An early Android app (`mobile/`, React Native with Expo) lets students import a course by scanning the teacher's QR code and read it; it runs the same peer-to-peer worker through Bare Kit, and shares courses while it's open. Browser isn't a good fit: the peer-to-peer layer uses UDP sockets, which browsers don't expose.

## Easy onboarding for non-technical teachers

Getting started only takes a nickname. A teacher who just wants to write a course, print it, or hand it out on a pen drive never has to touch a keypair to do it — and students never need one at all.

Setting up a sharing identity is a separate, dedicated onboarding step of its own — it only shows up once a teacher is ready to publish a course over the peer-to-peer network, not before. Peer-to-peer work runs in a separate native worker, and sharing is always an explicit choice; the keypair behind it is a teacher's persistent sharing identity, so it should be protected — it can't simply be replaced without changing that identity.

Znamo is an evolving project, so none of this should be read as a claim that every part of the app or network has undergone an independent security audit.

## Current implementation

Znamo is built with Electron, Vite, React, and TypeScript; the phone app with React Native. Course packages are stored as files on disk. The peer-to-peer layer uses Bare, Hyperswarm, Corestore, Hyperdrive, blind-pairing and hyper-multisig, in one worker (`packages/p2p`) shared by the desktop app, the phone and the seeder. The course format's types and logic are a package of their own too (`packages/course`), and so are the words in English and Serbian, Latin and Cyrillic (`packages/locales`).

The app supports course authoring, printing, versions, publishing, peer-to-peer sharing and importing with updates, programs, channels, boards, several maintainers per course, the headless seeder, and authoring by agents over MCP. See [CLAUDE.md](CLAUDE.md) and the [project docs](docs/) for architecture and implementation details.

## Future plan

- Integrate bitcoin donations to teachers. Detect if a teacher has left bitcoin info like bolt12 or a BTC address in their course and suggest a donation when the course is finished.
- More exercise types (draw shapes/3D figures with react-three-fiber, calculate area or circumference, support math LaTeX notation).
- Try to make a p2p course indexer (perhaps using Autobus), not using centralized services.
- React with emoji on a course.
- UX for forking existing courses.
- Exploration: paid, bespoke courses over p2p — a student sends their public key, a teacher makes a tailored course and signs it with both keys, and it's only sent once payment (e.g. via bolt12) is made. Likely a variant of the existing gated-course mechanism (an invite for one peer) rather than a new primitive — no other student is downloading it, so it wouldn't get the usual seeding benefit.

## Development

```sh
git clone https://github.com/znamo-app/znamo.git
cd znamo
npm install
npm run dev
```

Useful checks:

```sh
npm run check        # typecheck, lint, tests, and locale parity
npm run check:e2e    # build and exercise the Electron app with Playwright
npm run build        # production build
```

## Security and contact

Found a security problem? Please report it privately, as described in [SECURITY.md](SECURITY.md). For anything else, open an [issue](https://github.com/znamo-app/znamo/issues) or write to hello@znamo.app.

## License

Znamo is licensed under [AGPL-3.0-or-later](LICENSE). The maps, fonts and images it ships, and where they come from, are listed in [CREDITS.md](CREDITS.md).

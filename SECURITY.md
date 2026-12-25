# Security policy

Znamo holds things people care about: the courses teachers write, their students'
progress, and each teacher's publishing identity, the password-locked file that proves a
course comes from them. It also opens connections to other people's computers. If you
find a way to break any of that, please tell us privately first so we can fix it before
it's used against anyone.

## Reporting a vulnerability

**Please don't open a public issue, discussion or pull request for a security problem.**

Report it in one of two ways:

- **Email:** [security@znamo.app](mailto:security@znamo.app)
- **GitHub:** [report a vulnerability privately](https://github.com/sljuka/course-boy/security/advisories/new)
  (the repository's Security tab → "Report a vulnerability").

Helpful things to include:

- what an attacker can do, and what they need first (a shared course, a code, being on the
  same network, access to the computer, …);
- the steps to reproduce it, or a proof of concept, such as a course folder or a short
  script;
- the version of Znamo and your operating system;
- whether you'd like to be credited, and under what name.

You don't need a complete write-up: a short, clear report is welcome.

## What happens next

Znamo is maintained by a small team, so these are targets rather than guarantees:

- **Within 7 days:** we confirm we've received your report.
- **Within 14 days:** we tell you whether we can reproduce it and how serious we think it is.
- **Within 90 days:** we release a fix. Serious problems go first and may come much sooner.

We'll keep you informed along the way. Once a fix is released, we publish a GitHub
security advisory describing the problem and crediting you, unless you'd rather stay
anonymous. Please keep the details private until then, or until 90 days have passed,
whichever comes first. If you need a different timeline, tell us and we'll agree on one.

There's no bug bounty: we can't pay for reports, but we're grateful for them.

## Supported versions

Znamo is before 1.0 and released often. Only the **latest release** receives security
fixes. Students' and teachers' copies are offered updates from the app, so please check
that a problem still exists in the latest release before reporting it.

## What's in scope

Everything in this repository, including:

- **The desktop app** (`electron/`, `src/`): for example, a way for a course, a link or a
  message from another person to run code, read files outside the course, reach the
  preload bridge, or get past the window's restrictions or Content-Security-Policy.
- **Course packages** (`packages/course/`): a course is files only and must never carry
  code. A course that runs script (for example through an SVG in a diagram exercise),
  writes outside its own folder, or crashes the app for everyone who imports it is in scope.
- **Peer-to-peer sharing** (`packages/p2p/`): publishing, importing, updates, gated
  courses and invites, programs, channels, course boards, course activity, and courses with
  several maintainers. For example: changing a course you don't publish, getting into a
  gated course without an invite, getting a version online without the maintainers'
  approval, or learning who a student is from course activity.
- **The publishing identity**: recovering the identity or its password from the identity
  file, the app, or the worker, or using it to sign something the teacher didn't approve.
- **The agent (MCP) server** (`electron/mcp-server.ts`): reaching it from another computer or
  without its token, or using it to publish, share, remove things or touch the identity.
- **The headless seeder** (`seeder/`) and its Docker image.
- **The Android app** (`mobile/`).

## What's not in scope

- **Builds aren't code-signed yet.** This is known, and your operating system will warn
  you when you install Znamo. Reports that only say this aren't needed.
- **Problems in the libraries Znamo uses** (Electron, Bare, Hypercore, Hyperswarm and
  others), unless Znamo uses them in a way that makes things worse. Please report those
  to the library's own project; tell us too if Znamo is affected.
- **Attacks that need full control of the computer already**, such as malware running as
  the same user. Znamo can't protect against its own user account being taken over.
- **Denial of service by flooding the peer-to-peer network** or a seeder with traffic.
- **Social engineering**, such as persuading a teacher to share their identity file and
  password.
- **What a course says.** Courses are written by people, and a course can be wrong or
  misleading. That's a moderation question, not a security one.

## Testing responsibly

Please test only against your own computers, profiles and courses, and your own seeder.
For peer-to-peer testing, use a private test network as the e2e tests do (see
`ZNAMO_DHT_BOOTSTRAP` in `e2e/sharing-suite.mjs`), not courses or people on the public
network. Don't access, change or delete other people's data, and stop and tell us if you
come across any.

We won't take any action against anyone who reports a problem in good faith and follows
this policy.

# app-kit — working rules for Claude

Shared code that runs inside the Sabeel Institute apps (Kanban, the LMS).
Build, test and release tooling is `Sabeel-Institute/ci-tools`, not here.
**This repository is public**: no real names, content or production
figures, in code, docs, tests or commit messages.

`docs/DESIGN-RICH-TEXT.md` is the design and the source of truth for rich
text: what lives here, what each app keeps, the link rules, and the test
strategy. Read it before changing anything under `src/rich-text/`.
`docs/DESIGN-ASSISTANT-SIGN-IN.md` is the same for `src/assistant-sign-in/`.

## Layout

- `src/rich-text/core/`: plain TypeScript, no React. Runs in Node, a
  browser and on phones. Compiled to `dist/` by `npm run build:dist`, and
  `dist/` is COMMITTED: apps, their Cloud Functions and their Node scripts
  load it through the `@sabeel-institute/app-kit/rich-text` export, and an
  install builds nothing. CI fails when `dist/` is not the build of `src/`.
- `src/rich-text/ui/`: the editors, the display, the toolbar, the link
  panel and the mention list, shipped as TypeScript source for the app's
  bundler (`@sabeel-institute/app-kit/rich-text/ui`). They take colours,
  the app's `Sheet`, its `Icon` and link opening from `RichTextProvider`;
  the stand-ins `theme.ts`, `openLink.ts`, `viewState.ts`,
  `components/ui.tsx` and `components/Sheet.tsx` keep the files' imports
  as they were in Kanban.
- `src/assistant-sign-in/`: how a person's AI assistant signs in to an app's
  MCP server. Runs in the app's Cloud Function, on Node's built-ins alone.
  Compiled to `dist/` like the core.
- `test/`: Vitest. `npm test`, `npm run typecheck`.
- `harness/`: an Expo app with one screen of the rich text, never shipped
  to the apps: Load buttons open the editor on a fixture
  (`harness/fixtures.ts`), Save shows what was stored as text, and the
  display draws it. The browser and phone checks drive it. Its
  `package.json` lists its packages for autolinking; they are installed
  from the root, at the same versions (`test/repo.test.ts`).

## Installing

`npm ci`. The root manifest has no workspaces and no install, build or
prepare script, on purpose: an app installs app-kit from git, and npm
would otherwise "prepare" it, installing every devDependency (Expo, React
Native, Playwright) into a clone on each cold install of each app.
`test/repo.test.ts` fails on either. `react-native-enriched-html` runs
unpatched: 1.3.0 fixed the Android list race and the address escaping a
patch here once answered.
- `maestro/`: the phone checks, run against the harness by
  `scripts/native-e2e.sh android|ios`.

## Rules

- **One rule, one place.** Anything both editors decide (the link rules,
  mentions, the stored format) is a function in core that both call.
- **Never patch a library for behaviour, only for bugs.**
- **Every new check is broken once and seen to fail**, and the commit
  says what was broken.
- **A change to the stored format is a rollout question**: old app
  versions keep reading what new ones write. Say in the change which
  version floor it needs.
- **A connected assistant stays connected.** The client id and the stored
  tokens of `src/assistant-sign-in/` are held by people's assistants for
  months. Read what earlier versions wrote; never edit the first block of
  `signIn.test.ts` to match new code.
- Apps pin app-kit by commit; a change here reaches an app only when the
  app moves its pin.

## What is tested where

Rich text is tested HERE, on every surface, before an app takes a new
commit; each app keeps only a short check that the editor is wired into
it (its save path, its kit, Kanban's mentions). CI runs all of it on every
pull request:

| Job | What | Locally |
|---|---|---|
| core | unit tests (the assistant sign-in's included), type checks, `dist/` is the build | `npm test` |
| conformance | the phone parsers' ports against the browser | `npm run conformance` |
| web | the browser editor, panel, display, mentions | `npm run test:web` |
| android | the phone editor on the emulator | `scripts/native-e2e.sh android` |
| ios | the same on the iPhone simulator | GitHub only (needs a Mac) |

A check reads results from what Save stored (the harness shows it), never
from what the screen looks like, except the screenshots the phone checks
leave in `shots/native/` for a person to look at the display. What only a
real phone and a person can judge is `docs/HUMAN-CHECKS.md`.

Locally, Android needs a booted emulator (`adb`), JDK 17 or later, and
Maestro (`export PATH="$(scripts/install-maestro.sh):$PATH"`). The build is
a release build: no Metro, the JavaScript is inside the app. `harness/android`
and `harness/ios` are generated (`expo prebuild`) and ignored by git.

## Phone conformance

`npm run conformance` feeds seeded documents through Node ports of
react-native-enriched-html's Android and iOS HTML parsers
(`scripts/richtext-conformance/ports.mjs`) and compares what each phone
shows and saves with what the browser does. Run it whenever the core's
converters or the library's version change; CI runs both sets. It also
checks `phoneEditorLinks`, which reads every link from a phone editor's
HTML, against the links each library holds. The ports model the library
at 1.3.0, and the script refuses another version until they have been
checked against its source.

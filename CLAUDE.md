# app-kit — working rules for Claude

Shared code that runs inside the Sabeel Institute apps (Kanban, the LMS).
Build, test and release tooling is `Sabeel-Institute/ci-tools`, not here.
**This repository is public**: no real names, content or production
figures, in code, docs, tests or commit messages.

`docs/DESIGN-RICH-TEXT.md` is the design and the source of truth for rich
text: what lives here, what each app keeps, the link rules, and the test
strategy. Read it before changing anything under `src/rich-text/`.

## Layout

- `src/rich-text/core/`: plain TypeScript, no React. Runs in Node, a
  browser and on phones. Compiled to `dist/` by `npm run build`, and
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
- `patches/`: the patch to `react-native-enriched-html`. Each app applies
  it on install: `patch-package --patch-dir
  node_modules/@sabeel-institute/app-kit/patches`.
- `test/`: Vitest. `npm test`, `npm run typecheck`.

## Rules

- **One rule, one place.** Anything both editors decide (the link rules,
  mentions, the stored format) is a function in core that both call.
- **Never patch a library for behaviour, only for bugs.**
- **Every new check is broken once and seen to fail**, and the commit
  says what was broken.
- **A change to the stored format is a rollout question**: old app
  versions keep reading what new ones write. Say in the change which
  version floor it needs.
- Apps pin app-kit by commit; a change here reaches an app only when the
  app moves its pin.

## Phone conformance

`npm run conformance` feeds seeded documents through Node ports of
react-native-enriched-html's Android and iOS HTML parsers
(`scripts/richtext-conformance/ports.mjs`) and compares what each phone
shows and saves with what the browser does. Run it whenever the core's
converters or the library's version change. Not in CI: it takes about a
minute per set. The ports model the library at 1.1.1 with `patches/`, and
the script refuses another version until they have been checked against
its source.

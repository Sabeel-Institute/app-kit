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
  browser and on phones. Compiled to `dist/` on install (`prepare`), which
  is what apps, their Cloud Functions and their Node scripts load through
  the `@sabeel-institute/app-kit/rich-text` export.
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

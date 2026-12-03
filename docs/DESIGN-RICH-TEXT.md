# Rich text in app-kit: design

Status: proposed, for review before any code is written.

## Why

Kanban and the LMS store the same five-element markdown (bold, italic, bullet
list, numbered list, link) and edit it with the same two engines: Lexical in a
browser and `react-native-enriched-html` on phones. The LMS copy was ported
from Kanban, and since then each copy has been fixed on its own:

| Fixed in | Missing from | What |
|---|---|---|
| Kanban | LMS | `]` inside a link's words is escaped, so the link cannot save broken |
| Kanban | LMS | An empty bold or italic saves nothing, not visible asterisks |
| Kanban | LMS | The Android patch to the phone library: a numbered list no longer draws out of order with phantom rows, and a quote or `&` in a link's address survives a phone save |
| Kanban | LMS | Converters of the phone editor's own, so a phone shows and saves line breaks as the text is drawn (the LMS phone editor uses the browser's) |
| Kanban | LMS | Comments on phones drawn by the library's own text view, so Select all works |
| Kanban | LMS | The phone conformance check, which compares what each phone shows and saves with what the browser does |
| LMS | Kanban | A line break inside a list item survives saving (Kanban ends the list there, and the next item restarts at 1) |
| LMS | Kanban | Each paragraph runs in its own direction in a browser, so an Arabic paragraph reads right to left under an English one |
| LMS | Kanban | The web editor loads when a box first opens, not with the app |

And both have the bugs found in Kanban on 2026-12-02: a link cannot be edited,
a link added at the cursor can swallow the text around it, and a blank line
between paragraphs looks like nothing in a browser.

The aim is one copy of all of it, tested once, in its own CI, and used by
both apps.

## What moves, and what each app keeps

```mermaid
flowchart TB
  subgraph kit["app-kit / rich-text"]
    core["core: plain TypeScript, no React
    stored format, converters, link rules,
    mentions logic, agent markdown"]
    ui["components
    RichEditor (Lexical | enriched-html)
    RichText display, toolbar, link panel,
    mention list"]
    patch["patches/
    react-native-enriched-html"]
    ui --> core
  end
  subgraph app["each app"]
    screens["screens: where a box appears,
    drafts, saving, offline"]
    provider["RichTextProvider:
    colours, Sheet, opening a link"]
    people["mention candidates (Kanban)"]
    fns["Cloud Functions"]
  end
  screens --> ui
  provider --> ui
  people --> ui
  fns --> core
```

**Moves to app-kit**

- **Core** (runs in Node, a browser and on phones): `parseRich`,
  `serializeRich`, `normalizeMarkdown`, `toPlainText`, `isSafeHref`,
  `paragraphDirection`, the HTML converters for both editors and the phone
  display, `fromAgentMarkdown`, the mention rules (`extractMentions`,
  `mentionSuggestions`, `activeMentionQuery`, ...), and the new link rules
  (below).
- **Components**: `RichEditor` (`.web.tsx` Lexical, `.tsx` enriched-html),
  `RichText` and its two display views, the toolbar, the link panel, the
  mention list, its popover placement (`mentionAnchor`) and its keyboard
  and blur handling (`useMentionPolicy`). The mention work moves as it is,
  with its tests: the trigger, the placement over the caret and the
  keyboard handling were each paid for once.
- **The patch** to `react-native-enriched-html`.
- **The rules** now written in Kanban's `CLAUDE.md` under "Descriptions and
  comments are rich text" move to app-kit's `CLAUDE.md`. Each app's own file
  then points there.

**Stays in each app**

- Which screens have a box, and everything about saving: who owns the draft,
  closing only once the save lands, offline behaviour.
- Which people can be mentioned (Kanban: the board's members, and `@all`
  where allowed). The LMS passes none, and mentions are off.
- What opening a link does (each app's `openLink`).
- Its own screen tests: the width sweep, flows that save to its backend.

**Small pieces the components need from the app**, given once through a
`RichTextProvider` at the app's root:

| Need | Why the app supplies it |
|---|---|
| Colours and type sizes (a dozen named values) | Both apps use the same palette, but their theme objects are named differently. The app maps its tokens once. |
| `Sheet` (the panel the link editor opens in) | Every sheet in an app must look and handle the keyboard like that app's other sheets. |
| `openLink(href)` | Each app already has one. |

The button, text field and icon button the toolbar and link panel use are
app-kit's own, built to the rule both apps follow: icon buttons are a real
44x44 box with a 24-point glyph and an accessibility label. The LMS toolbar
today builds 22-point icons in boxes of its own size; it moves to this.

## Choosing the better half

| Part | Start from | Bring in from the other |
|---|---|---|
| Stored format (`richtext.ts`) | Kanban: `]` escape, empty marks, fuzz-tested | LMS: line breaks inside list items; `paragraphDirection` |
| Web editor's HTML to markdown | Kanban | LMS: what its list fix needs on the way in |
| Phone editor converters | Kanban (the LMS phone editor uses the browser's converters, which is what Kanban's phone converters were written to fix: iPhone line breaks, soft breaks and blank lines) | |
| Web editor | Kanban: link editing (uncommitted on `fix/edit-link`), mentions | LMS: lazy loading |
| Phone editor | Kanban: link editing, mentions, keyboard handling | |
| Display, browser | Kanban | LMS: per-paragraph direction |
| Display, phone | Kanban: the library's own text view (Select all, list indents) | LMS: per-paragraph direction where the library does not already do it |
| Toolbar | Kanban (44x44 icon buttons) | |
| Link panel | Kanban, rewritten to the link rules below | |
| Tests | Kanban's unit, fuzz, conformance and browser suites | LMS's unit tests, as extra cases |

## Behaviour

### Links

These follow Google Docs, checked by hand on 2026-12-02. The rules are one
function in core that takes the text, the links in it and the selection, and
returns what the panel opens with and what saving replaces. Both editors
call it and only translate its answer into their engine's calls.

1. **Cursor touching a link, nothing selected** (at its start, inside it or
   at its end): the panel opens as **Edit link**, with that link's words and
   address. If one link ends and another starts at the cursor, the one after
   the cursor wins.
2. **Selection touching part of one or more links**: it widens to cover them
   all. The panel shows the widened text and the first link's address.
   Saving makes one link.
3. **Selection touching no link**: **Add a link**, Text filled from the
   selection, address empty.
4. **Nothing selected, not touching a link**: **Add a link**, both empty.
   Only the new words are linked.
5. **Changing the words**: the new words take the formatting of the first
   word they replace.
6. **A selection across lines or list items**: it becomes one line, one
   link.
7. **Text left empty**: the address becomes the words.
8. **Remove link**: a plain button in the panel, no confirmation. The words
   stay, with their formatting.
9. **Typing at either edge of a link, or straight after adding one**: the
   typed text stays plain.

Never patch a library for behaviour, only for bugs. Where both engines
already behave the same way, take that. Where they differ or have no say,
the rule above decides, and our code does it.

### Blank lines between paragraphs

A paragraph break is drawn as a full blank line in a browser, as phones
already draw it: the gap between paragraphs is one line of body text, not
8 points. Nothing about what is stored changes.

### Direction

Each paragraph, list item and line runs in the direction of its first strong
letter: Arabic right to left, English left to right. A list holding a
right-to-left item gets the markers the phone library needs to draw it.

## Packaging

- One repository, `Sabeel-Institute/app-kit`; one npm package,
  `@sabeel-institute/app-kit`, installed from GitHub pinned to a commit, as
  ci-tools is. Two entry points: `@sabeel-institute/app-kit/rich-text`
  (core) and `@sabeel-institute/app-kit/rich-text/ui` (components).
- **Shipped as TypeScript source, with no build step.** Metro, esbuild
  (which bundles both apps' Cloud Functions) and Vitest all read TypeScript
  from `node_modules`, and Metro resolves `.web.tsx` there as it does in the
  app. app-kit's CI type-checks it with the stricter of the two apps'
  settings, so it compiles in both.
- **The engines are peer dependencies**: `lexical` and `@lexical/*`,
  `react-native-enriched-html`, `react-native-keyboard-controller`,
  `react-native-reanimated`, `react`, `react-native`. Each app installs them
  and npm refuses an install whose versions disagree with app-kit's. Kanban
  allows minor upgrades today and the LMS pins exact versions; both move to
  exact versions, because the patch and the conformance ports describe one
  exact version of the phone library.
- **The patch** ships in `patches/`, and each app applies it on install:
  `patch-package --patch-dir node_modules/@sabeel-institute/app-kit/patches`.
  A test in app-kit's test app fails if the installed library is unpatched,
  or once upstream no longer needs the patch, as Kanban's does today.
- **The Cloud Functions** use core only. esbuild bundles it into each
  function, so nothing extra is installed on the server.

## Tests and CI

Everything below runs on every pull request to app-kit unless it says
otherwise. Every new check is broken once and seen to fail before it is
relied on.

- **Core unit tests**: both apps' tests, merged. The link rules get a table
  test per rule and per edge case above.
- **Round-trip fuzz**: seeded documents, `parseRich(serializeRich(doc))`
  keeps every word and link.
- **Phone conformance**: the Node ports of the phone library's two HTML
  parsers, compared with the browser. A short run on every pull request; the
  full run (minutes) nightly and whenever the library's version moves.
- **A test app** (`harness/`), a small Expo app with no backend. Each screen
  is one editor, with the stored markdown shown beneath it in plain text and
  the display drawn from it. Variants: with mentions, without, a long
  document, right-to-left text. Showing the stored text on screen is what
  lets the phone tests check what is saved, not only what is drawn.
- **Browser suite** (Playwright, against the test app's web build): every
  link rule, typing at link edges, blank lines, mentions, lists with line
  breaks, pasting, direction. Each checks the stored text exactly.
- **Phone flows** (Maestro), on the Android emulator and the iPhone
  simulator: the same cases, each step screenshotted and the stored text
  asserted. The screenshots are kept as the run's artifact so a person can
  audit each step, as the apps' native runs do today.

Whether ci-tools' `native-e2e` can drive an app with no Firebase backend is
not yet known. If it cannot, app-kit gets that support through a ci-tools
pull request rather than its own copy of the tooling.

## Adoption

Each step is its own pull request, proven before the next.

1. **Build app-kit** from the table above, with its CI green.
2. **Kanban moves onto it.** Its local rich-text files are deleted and
   imports point at app-kit. Its own suites (the rich-text browser suite,
   the width sweep, the native flows) pass with only the expected changes:
   the link rules, the paragraph gap, list line breaks, direction. It ships
   as a normal release.
3. **The LMS moves onto it**, the same way, adding phone flows for the
   instructions editor and a student's answer, which it lacks today. It
   ships as a normal release.

**Rollout.** Old app versions keep reading text the new ones write:

- **Kanban, before its floor moves**: an old Kanban reads a list item's
  line break, which new builds write as an indented line under the item, as
  a paragraph that ends the list. So Kanban's adoption release raises its
  version floor.
- **LMS, before its floor moves**: an old LMS already reads `\]` (its parser
  unescapes `]`), and it already writes and reads list line breaks. The
  phone patch and the display changes are local to the new build. Raising
  its floor is still the simple choice, so that every reader shares one
  copy.
- No stored text needs migrating: every change is to how text is drawn,
  edited, or written from now on.

## Decisions to make

1. **TypeScript source, no build step** (recommended), or a compiled build
   committed with the source.
2. **`Sheet` from the app** (recommended), or app-kit's own sheet in both
   apps.
3. **Lazy-load the web editor in Kanban too** (recommended): the LMS's
   measure is 127 KB gzipped off every first page load. The cost is a brief
   spinner the first time a box opens.
4. **Raise both apps' version floors** with their adoption releases
   (recommended).
5. **Phone display through the library's own text view in both apps**
   (recommended): it is what gives Select all and indented list lines in
   Kanban today.

## Not in this work

- A rich-text engine of our own.
- Anything outside rich text: sign-in, the tab layout, the More page and a
  shared set of buttons and fields for all three apps are a later, separate
  decision.
- Rich text in the Time Tracker, which has none.

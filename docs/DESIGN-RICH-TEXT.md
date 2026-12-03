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

A phone editor reports only the link at the caret, and an iPhone not even
that at a link's end (it reads the character after the caret). So before
the panel opens, the phone editor reads every link from its own HTML
(`phoneEditorLinks`), and trusts the offsets only when that HTML's text is
exactly the editor's; otherwise the reported link is all the rules get.
Conformance checks the reading against both libraries' parsers.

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
- **Core ships compiled, the components as TypeScript source.** Core is
  built to `dist/`, which is committed, because Node scripts and Cloud
  Functions load it and Node refuses TypeScript inside `node_modules`. The
  components are TSX for the app's bundler: Metro resolves `.web.tsx` there
  as it does in the app. app-kit's CI type-checks them with the stricter of
  the two apps' settings, so they compile in both. **An install builds
  nothing**: the manifest has no workspaces and no install, build or
  prepare script, or npm would install every devDependency into a clone to
  prepare it on each app's install.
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

## Testing

The bugs found so far are a sample, not the list. A suite that checks only
those would pass while the next one ships. So the suite is built from the
*kinds* of failure they belong to, from where our own code sits, and from
methods that find faults nobody predicted.

### Where each check runs

| Surface | Check | Runs |
|---|---|---|
| Core (Node) | unit and fuzz tests | `npm test`, CI |
| Both phones' parsers | conformance: Node ports of the library's two HTML parsers against the browser | `npm run conformance`, CI |
| Browser | `scripts/web-e2e.mjs` drives the harness app's editor, panel, display and mention list | `npm run test:web`, CI |
| Android | `maestro/` on the emulator, against the harness app | `scripts/native-e2e.sh android`, CI |
| iPhone | the same flows on the simulator | CI (macOS) |
| A real phone, a person | `docs/HUMAN-CHECKS.md` | before a release |

Results are read from what the harness stored, not from the screen. Each
app keeps a short check of its own wiring: the editor opens there, saves
through its storage and draws back.

### Where the risk is

The engines (Lexical, `react-native-enriched-html`) are tested by their
authors. Our risk is in the code between them and in what we assume about
them:

```mermaid
flowchart LR
  md[(stored markdown)]
  md -- "markdownToHtml" --> lex[Lexical]
  lex -- "htmlToMarkdown" --> md
  md -- "markdownToPhoneEditorHtml" --> phone[enriched-html editor]
  phone -- "phoneHtmlToMarkdown" --> md
  md -- "parseRichForDisplay" --> webview[browser display]
  md -- "richDocToDisplayHtml" --> phoneview[phone display]
  rules["link rules, mentions,
  toolbar commands"] -. offsets and nodes .-> lex
  rules -. offsets and ranges .-> phone
```

Every arrow is ours. Each converter, each translation of a rule into an
engine's offsets or nodes, and each assumption about how an engine behaves
gets tested directly.

### What the bugs so far teach

| Bug | The kind of failure | Where else it could be hiding |
|---|---|---|
| A link could not be edited | A user path no test walked | Every toolbar action in every caret and selection state |
| Adding a link at the cursor linked the text around it | An engine call with a collapsed selection does something else than with a range | Bold, italic, lists and mentions with a collapsed caret; at the start and end of a line, item and document |
| Lexical threw "selection has been lost" | Editing the engine's model in an order it refuses | Every command that removes or replaces nodes |
| A blank line showed in a phone but not in a browser | Two surfaces drawing the same text differently | Every element: spacing, list indents, link colour, line height, direction |
| `[draft](note)` lost its parentheses; a link stopped being one on its *second* save | Escaping that holds for one trip and not for the next | Every character in the escape set, at every position, saved again and again |
| Android drew a numbered list out of order | The engine's own code, running on two threads | Many views mounting at once; cold starts |
| iPhone made `<br>` a line break only beside another tag | The engine's parser differs from our idea of HTML | Every HTML shape we hand to either phone parser |
| The editor came up in Times at 16 points | Something no assertion looked at | Fonts, sizes and colours in each editor and each display |
| Typing was slow on a busy card | A cost that grows with the screen | Long documents, many comments, many links |
| A check passed with the feature removed | The test, not the code | Every new check |

### Edge conditions to explore

Beyond what has gone wrong already. Each one becomes test cases, fuzz
generator weights, or both.

**Characters**

- Arabic with diacritics (harakat), ligatures, Arabic-Indic digits.
- Mixed right-to-left and left-to-right text in one line.
- Emoji made of several code points: skin tones, families joined by
  zero-width joiners, flags.
- Zero-width characters (ZWJ, ZWNJ), no-break spaces typed by the user,
  tabs, Windows line endings, U+2028.
- **A link, bold or mention boundary falling inside one of those
  clusters.** Offsets are counted in UTF-16 units in JavaScript, Java
  and iOS, and a boundary between a base letter and its mark, or inside
  an emoji, corrupts it.
- Text that looks like markup:
  - `<b>`, `&amp;`, `&nbsp;` typed as text;
  - every escape character at the start of a line, at the end, doubled,
    and beside a mark or a link;
  - `2026. A good year` and `1)` at the start of a line;
  - a numbered list that starts at 3.

**Formatting**

- Bold that starts or ends with a space.
- Bold and italic overlapping without nesting.
- Marks that partly cover a link, or the other way round.
- Two bold runs touching.
- A mark that ends exactly where another starts: a known gap in the
  parser, kept as a recorded expectation until it is fixed.
- Empty things: an empty document, only blank lines, an empty list item,
  a link with no words, a link whose words are its address.

**Links**

- Addresses with parentheses, spaces, `&`, `#`, quotes, percent escapes,
  non-Latin domains, upper-case schemes, or surrounding whitespace.
- Unsafe schemes in mixed case or behind control characters or entities
  (`JaVaScRiPt:`, `\x01javascript:`, `javascript&colon;`), and `data:` and
  `vbscript:`.
- Links side by side, at the start or end of a line, item or document,
  inside a list item.
- Very long addresses.
- A bare address next to a real link: the display links bare addresses
  as it draws, and the two must not overlap.

**Lists**

- Tab and Shift+Tab inside an item: nesting is outside the vocabulary.
- Enter on an empty item, Backspace at the start of an item.
- A bullet list straight after a numbered one, and two lists separated by
  a blank line.
- A line break inside an item, and a paragraph inside one.

**Editing**

- Every toolbar button in every state: collapsed caret and range; within
  a word, across marks, across lines and items, the whole document; at the
  start and end of the document; inside a link, inside a list.
- Undo and redo after each of our own commands.
- Select all and delete.
- Backspace into a link, then typing.
- Autocorrect changing a word inside a link.
- Arabic keyboard input, and IME composition for languages that compose,
  including with `@`.
- Dictation.
- The markdown shortcuts the web editor turns on: typing `- `, `1. `,
  `**x**`, and `# `, which is outside the vocabulary and must not survive
  as a heading.
- **Paste** from Google Docs, Word and a web page (headings, tables,
  images, nested lists, colours), plain text that looks like markdown, a
  URL over a selection, several paragraphs into a list item or a link.
  Paste is the main way out-of-vocabulary content gets in.

**Lifecycle**

- The stored text changing under an open editor (someone else saved).
- Closing the editor, or the screen, while the link panel is open.
- Rotating, going to the background and coming back.
- On the web, the editor's code failing to load, and typing before it
  has.

**Mentions**

- `@` inside an email address, after punctuation, at the start of a line.
- Arabic names and duplicate names.
- A mention inside bold, a link or a list.
- Deleting part of a mention.
- A mention of someone no longer on the board.
- The server and the client agreeing on who was mentioned.

**Display**

- The same document drawn the same way in a browser, on Android and on an
  iPhone: spacing, list markers in right-to-left items, wrapping of long
  words.
- Taps landing on the right link after spaces are turned into no-break
  spaces.
- Copying text out of the display: no markup characters, and nothing odd
  pasted elsewhere.

**Old and new app versions**

- What a new build writes, read by the parsers in the builds people
  have installed today.
- What old builds wrote, read by the new one.

### Methods

Hand-written cases cover what we can name. These find what we cannot:

1. **Properties, fuzzed, across every converter.** Not only
   `parseRich(serializeRich(doc))`:
   - **Saving is stable:** a second save writes the same bytes as the
     first.
   - **The web editor round trip,** in a real browser, not a simulated
     one: markdown, into Lexical, back to markdown, unchanged.
   - **The phone editor round trip,** through the Node ports of both
     phone parsers on every pull request, and through the real editor on
     the Android emulator and the iPhone simulator nightly. The real run
     also checks the ports themselves, which can drift from the native
     code.
   - **The display matches:** the browser's display and each phone's
     display hold the same words, marks, links and direction.
   - **No unsafe output:** no text the user typed reaches HTML unescaped,
     and every link in any output passes `isSafeHref`.

   The generators lean on the edges above: boundaries, escape characters,
   clusters, right-to-left text. Each failure found is kept as a
   permanent case.
2. **Random editing sessions against a model.** The test app exposes its
   editor to the test. A script plays random sequences of operations
   (type, select, bold, add, edit or remove a link, Enter, Backspace,
   lists, undo, paste) on the real editor, and after each step compares
   the stored text with what a simple reference model in core says it
   should be. This finds interactions nobody wrote down. It runs on the
   web on every pull request and on both phones nightly.
3. **Web against phone.** The same sequence of operations, on the web and
   on each phone, must store the same text. This is the test of "the same
   on every surface".
4. **Assumption tests.** Each thing we rely on an engine to do gets a test
   of its own, run against the installed engine:
   - Lexical never extends a link with typed text;
   - the phone library reports a link's range in the same offsets as the
     selection;
   - iPhone's `<br>` handling;
   - the patch is applied.

   An upgrade that changes one fails by name, not as a mystery three
   layers up.
5. **Mutation testing.** A tool changes our code one small edit at a time
   (flips a condition, drops an escape) and checks that some test fails.
   Edits no test notices mark holes in the suite. Core runs it nightly.
   Every hand-written check is also broken once by hand and seen to fail
   before it is relied on.
6. **Pictures, compared and looked at.** A fixed set of documents is drawn
   in the browser, on Android and on the iPhone at every run. Each picture
   is compared with the last accepted one, and kept for a person to look
   at. That is how a wrong font or a missing blank line gets caught.
7. **Old readers.** Today's parsers from Kanban and the LMS are kept as
   fixtures. Everything the new code writes is read with them, so a change
   that would show an older installed app something different is known
   before release, along with which version floor it needs.
8. **Load and threads.** Many displays mounting at once, repeated cold
   starts on Android, long documents, and typing speed on a busy screen
   compared with an empty one.
9. **Coverage.** Every branch of core and of the editors' command code is
   covered, or listed as deliberately not covered, with the reason.

### The human script

A person's time is the most expensive check there is, so it is spent only
where automation cannot reach, and on the things that would hurt most if
they broke. `docs/HUMAN-CHECKS.md` is a script anyone can follow in about
fifteen minutes, in a real app's editor on a scratch card or assignment,
with no knowledge of the code:

- each step is one action and what should be seen, in plain words;
- the steps are ordered by impact, so a tester with five minutes does the
  most important five;
- it covers what only a real phone and a real person exercise: an Arabic
  keyboard, autocorrect and swipe typing around a link and a mention,
  dictation, paste from Google Docs and Word on a phone, copying out of the
  display, opening a link into the real browser, the keyboard over the
  toolbar on a small phone, and TalkBack and VoiceOver reading the toolbar
  and a link;
- it ends with a short form to fill in (device, system version, app
  version, each step passed or failed, a screenshot of any failure).

It is run before each release that changes rich text, and each failure it
finds becomes an automated case where one can be written. Until a real
phone can be driven remotely, the Android emulator stands in for the steps
that need no physical keyboard or microphone, and the iPhone simulator runs
in CI.

### What runs when

| When | What |
|---|---|
| Every pull request | Unit and table tests, fuzz properties (a few thousand documents each), the short phone-parser run, assumption tests, the browser suite and random web sessions, the phone flows on both simulators with screenshots and stored-text checks, picture comparison, old readers |
| Nightly | Long fuzz runs, the full phone-parser run, real phone round trips, random sessions on both phones, mutation testing, load tests |
| When an engine's version moves | Everything nightly runs, plus the ports checked against the new source before they are trusted |

Each run keeps its screenshots, reports and failing seeds as artifacts. A
failing seed reruns exactly.

### The test app

A small Expo app with no backend, built for the web, Android and iPhone.
Each screen is one editor, with the stored markdown shown beneath it in plain
text and the display drawn from it. Variants: with mentions, without, a long
document, right-to-left text. Showing the stored text on screen is what lets
the phone tests check what is saved, not only what is drawn. A test-only
bridge lets a script drive the editor's commands directly, for the random
sessions; Maestro drives it as a person would, for real taps and typing.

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

## Decisions (taken 2026-12-02, as recommended)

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

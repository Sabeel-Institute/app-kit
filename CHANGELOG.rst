Changelog
=========

Unreleased
----------

- The Android device test runs on an emulator only, never on a real phone or
  tablet adb has found over Wi-Fi.
- ``assistant-sign-in``: how a person's AI assistant signs in to an app's
  MCP server, from the LMS and Kanban, which each had their own. Connections
  made with either keep working.
- CI runs the iPhone flows on every main push and on a pull request with
  the ``ios`` label, no longer on every pull request; its steps have time
  limits of their own.
- Rich text core, from Kanban: the stored format, the converters for both
  editors and the phone display, agent markdown, mentions and people
  matching.
- From the LMS: a line break inside a list item stays in it;
  ``paragraphDirection``.
- The phone display draws a list item holding a line break as typed
  markers, the later lines indented under the item's words.
- The link rules (``linkTarget``, ``linkEdit``), following Google Docs.
- The phone editor opens a list item holding a line break as an item per
  line: no phone editor keeps the break (Android split the item, iOS
  joined its lines without a space), so it shows what it saves.
- The web display runs each paragraph and list item in the direction of
  its first strong letter (from the LMS).
- The editors take ``label``, what a screen reader calls the field.
- Test ids on the toolbar (``rich-bold`` … ``rich-link``) and the link
  panel (``link-address``, ``link-text``, ``link-add``, ``link-save``,
  ``link-remove``).
- ``rich-text/ui/display`` and ``rich-text/ui/editor``: the same
  components split, so an app can load the editor on demand.
- ``scripts/richtext-conformance.mjs``, from Kanban: Node ports of the
  phone library's two HTML parsers, and what each phone shows and saves
  against the browser (``npm run conformance``), in CI.
- The phone editor reads every link from its own HTML
  (``phoneEditorLinks``) before opening the link panel. An iPhone reports
  no link with the caret at a link's end, so the panel opened as Add a
  link right after adding one; a selection across several links now widens
  over all of them on a phone too.
- ``testID`` reaches the phone editor's field.
- ``harness/``, an app with one screen of rich text, and the checks that
  drive it: the browser (``npm run test:web``, from Kanban's rich-text
  suite) and the phones (``maestro/``, on the Android emulator and the
  iPhone simulator), all in CI.
- An app installing app-kit from git gets its files and nothing else: the
  manifest has no workspaces and no lifecycle script (``build`` is
  ``build:dist``), so npm no longer installs every devDependency into a
  clone to "prepare" it.
- ``react-native-enriched-html`` 1.3.0, unpatched: the library fixed the
  Android list race and link-address escaping that ``patches/`` answered,
  and ``patches/`` and ``patch-package`` are gone. The conformance ports
  follow its parsers (entities, decoded link addresses, a newline in text
  read as a space).
- On an iPhone, Link at a link's end opens Edit link while the editor
  holds an empty list item (#7): the library counts offsets without the
  item's hidden character, as Android does, so ``phoneEditorLinks``
  answers there. ``decodeDisplayHref`` is gone; both phones hand back a
  tapped address decoded.
- On an iPhone, typing on the blank line under a list writes a line of
  its own, not a new item of that list (#8; the library, from 1.3.0).
- On an iPhone, a tap on the phone editor's border, outside its text,
  focuses it: the library lays the padding out around its text view, where
  a tap reached nothing.

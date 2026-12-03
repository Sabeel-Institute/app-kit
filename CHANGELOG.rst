Changelog
=========

Unreleased
----------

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
- ``scripts/richtext-conformance.mjs``, from Kanban: Node ports of the
  phone library's two HTML parsers, and what each phone shows and saves
  against the browser (``npm run conformance``).

/**
 * The rich-text vocabulary: markdown in, typed nodes out, and back again.
 *
 * Descriptions and comments are stored as **markdown**, which nobody types and
 * nobody sees — the editors are WYSIWYG on both surfaces and markdown is only
 * the storage format. This module is the single definition of what that format
 * may contain.
 *
 * FIVE ELEMENTS, and nothing else: bold, italic, bullet list, ordered list,
 * link. No headings, code, quotes, underline, strikethrough, tables or images
 * (attachments cover images). The vocabulary is small because that is what the
 * team's real content needs — measured, not guessed — and because a small
 * vocabulary is what makes the round trip provable.
 *
 * TWO ASYMMETRIES ARE DELIBERATE:
 *
 * 1. **Parse tolerantly, serialize canonically.** The parser accepts `-`/`*`/`+`
 *    bullets, `1.`/`1)` numbering and any start number; the serializer emits one
 *    form of each. `normalizeMarkdown` is therefore idempotent, and that is the
 *    contract the tests assert.
 *
 * 2. **The escape set equals the parse set.** We escape exactly what we
 *    interpret — `\`, `*`, `[`, a `]` inside a link's words (the one place a
 *    `]` means something), and a line-leading `-`/`+`/`N.` — and nothing
 *    more. NOT `_`, backtick or `~`: those are not part of the vocabulary, so
 *    escaping them would store `snake\_case\_name`, which is noise in a field a
 *    backfill script or a raw-field glance will one day read.
 *
 * Escaping is the whole correctness story. Without it, typing `2 * 3 * 4` and
 * reopening gives `2 <i>3</i> 4` — silent corruption of someone's real notes.
 * The hand-written escape list is NOT the correctness criterion, though: the
 * criterion is `parseRich(serializeRich(doc))` deep-equalling `doc`, which the
 * round-trip suite enforces with seeded fuzz. Escape minimally and let the
 * property test find what the list missed.
 *
 * HTML is never produced or interpreted here. The parser emits typed nodes. In
 * a browser the renderer maps them to RN `Text`, so a description containing
 * `<script>` renders as literal characters with no sanitiser to get wrong; on a
 * phone `richDocToDisplayHtml` writes HTML for a native view, and its escaping,
 * tested in `richtextHtml.test.ts`, is what keeps those characters literal.
 */
/** The five. Nothing outside this list exists anywhere in the pipeline. */
export declare const RICH_VOCABULARY: readonly ["bold", "italic", "bullets", "numbers", "link"];
export type RichElement = (typeof RICH_VOCABULARY)[number];
export type RichInline = {
    kind: 'text';
    text: string;
} | {
    kind: 'bold';
    content: RichInline[];
} | {
    kind: 'italic';
    content: RichInline[];
} | {
    kind: 'link';
    href: string;
    content: RichInline[];
};
export type RichBlock = {
    kind: 'paragraph';
    content: RichInline[];
} | {
    kind: 'bullets';
    items: RichInline[][];
} | {
    kind: 'numbers';
    items: RichInline[][];
};
export type RichDoc = RichBlock[];
/**
 * Schemes a link may carry. Anything else keeps its text and loses its link —
 * a `javascript:` URL in a description must never become tappable.
 *
 * Deliberately a prefix allowlist rather than a blocklist: `%6a%61vascript:`
 * and friends fail it by not starting with something permitted, so there is no
 * decoding step to get wrong.
 */
export declare function isSafeHref(href: string): boolean;
/**
 * One run of inline content.
 *
 * Order matters: `***` before `**` before `*`, or `**bold**` parses as two empty
 * italics and `***both***` parses as bold followed by a stray asterisk.
 *
 * `***x***` is genuinely ambiguous in markdown — bold-in-italic and
 * italic-in-bold render identically — so it is parsed to ONE canonical nesting
 * (bold outside). Both orders serialize to the same string and come back as the
 * canonical one, which is why the round-trip contract is stated over
 * `normalizeMarkdown` rather than over raw AST equality.
 */
export declare function parseInline(source: string): RichInline[];
export declare function serializeInline(nodes: RichInline[], inLink?: boolean): string;
/**
 * Markdown → typed blocks. Tolerant by design; see the header.
 *
 * Adjacent non-blank lines stay in ONE paragraph joined by a newline, and a
 * blank line starts a new one. That is what makes `"a\nb"` and `"a\n\nb"`
 * survive a round trip as different documents — collapsing them would silently
 * reflow someone's text.
 */
export declare function parseRich(markdown: string): RichDoc;
/** Typed blocks → canonical markdown. Ordered lists always renumber from 1. */
export declare function serializeRich(doc: RichDoc): string;
/**
 * The canonical form of any markdown we are handed.
 *
 * Idempotent: `normalizeMarkdown(normalizeMarkdown(x)) === normalizeMarkdown(x)`.
 * Everything written to Firestore goes through this, so the character counter
 * and the stored string can never disagree.
 *
 * An empty document serialises to exactly `''` — not `'\n'`, not a stray
 * paragraph. Three things depend on it: `firestore.rules` requires
 * `body.size() > 0`, `addComment` early-returns on an empty trim, and the card
 * screen shows "No description yet." on a falsy description.
 */
export declare function normalizeMarkdown(markdown: string): string;
/**
 * The words a reader sees, with every mark removed.
 *
 * Used for SEARCH — matching the raw markdown would make `**bold** text` fail a
 * search for "bold text", because the marks split words a human reads as
 * adjacent — and for `extractMentions`, where it also stops a `mailto:` href
 * contributing a phantom handle.
 *
 * Link TEXT survives; link targets do not. That is a deliberate, small
 * regression: URLs used to be searchable as description text.
 */
export declare function toPlainText(markdown: string): string;
export declare function autolink(nodes: RichInline[]): RichInline[];
/** What the RENDERER parses: the stored document, plus tappable bare URLs. */
export declare function parseRichForDisplay(markdown: string): RichDoc;
/**
 * The direction a paragraph runs: from its first strong character, so an
 * Arabic line reads right to left and an English one left to right, each on
 * its own, whatever the app's direction. `null` when nothing in it is strong
 * (digits, punctuation), which keeps the reader's default.
 */
export declare function paragraphDirection(text: string): 'rtl' | 'ltr' | null;

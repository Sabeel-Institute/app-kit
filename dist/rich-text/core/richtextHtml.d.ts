/**
 * The HTML seam — the ONLY thing either editor speaks.
 *
 * This HTML is never rendered in a browser and never stored. It exists so that
 * Lexical (web) and `react-native-enriched-html` (the phones) can hand documents
 * to us and take them back, while **markdown remains the single storage
 * format**. Both surfaces go through one converter, so the same keystrokes
 * produce byte-identical markdown from a phone and from a browser — which is
 * what makes the round-trip proof testable at all.
 *
 * `htmlToMarkdown` IS the paste whitelist. It cannot emit anything outside the
 * five-element vocabulary because it does not know anything else, so a pasted
 * heading, table or `<script>` is reduced without needing a paste handler.
 *
 * Hand-rolled rather than `DOMParser`: this module runs under Node for vitest
 * and under Hermes on the device, and two parsers for one job is exactly the
 * "two boxes doing the same thing" failure the repo already warns about.
 */
import { type RichDoc } from './richtext';
import type { LinkSpan } from './links';
/** What the BROWSER editor (Lexical) opens with: a soft break is a `<br>`, which it keeps. */
export declare function markdownToHtml(markdown: string): string;
/**
 * What a PHONE editor opens with: each line of a paragraph its own `<p>`, a
 * bold or link that spans the break reopened on the next line, and a blank
 * line (`<br>`) between blocks. `phoneHtmlToMarkdown` reads it back.
 *
 * It is drawn the way the card shows the same text (`richDocToDisplayHtml`):
 * lines of a paragraph one under the other, a blank line between paragraphs.
 * The phone editors have no paragraph spacing and no line break inside a
 * paragraph, so a line is a `<p>` and a paragraph break an empty line, which
 * both phones' editors write back as `<br>`. Opened without the blank lines,
 * a description's paragraphs ran together in the editor while the card
 * showed them apart, and came back apart only on save (Faisal, 2026-11-14).
 *
 * No `<br>` INSIDE a paragraph: iOS makes `<br>` a newline only beside
 * another tag, so `line<br>line` opened as one line there and saved that way.
 */
export declare function markdownToPhoneEditorHtml(markdown: string): string;
/**
 * Markdown from a PHONE editor's HTML: what `markdownToPhoneEditorHtml` opens,
 * as the editor hands it back. Lines next to each other are lines of one
 * paragraph; a blank line ends it. So the editor keeps the text's shape as the
 * card draws it: a line typed with one Return stays a line, two make a new
 * paragraph, and a soft break survives an edit on a phone.
 */
export declare function phoneHtmlToMarkdown(html: string): string;
/**
 * The address a phone hands back when a link is tapped, as it was before
 * `encodeHref`. iOS returns the attribute as written, escapes included, so
 * `?a=1&b=2` would open as `?a=1&amp;b=2`; Android decodes it already, and
 * decoding twice would turn a literal `&amp;` in an address into `&`.
 */
export declare function decodeDisplayHref(href: string): string;
/**
 * The HTML a phone's native text view draws: the one thing here that IS
 * rendered, on Android and iOS only, and never by a browser. Escaping here is
 * what keeps a typed `<script>` as characters on a phone.
 *
 * Takes the parsed document rather than markdown, so the phones draw what
 * `parseRichForDisplay` produced for the web too and the surfaces cannot
 * disagree about the words. It differs from `markdownToHtml` in what the two
 * platforms' parsers need in order to draw the same thing:
 *
 *  - `<html>` around the body sends it down the library's parser directly. Its
 *    normaliser exists for HTML from elsewhere, and everything here is ours.
 *  - `<br>` BETWEEN blocks, where a single text view has no margins to offer.
 *  - Each LINE of a paragraph is a `<p>` of its own, never a `<br>` inside one.
 *    iOS turns `<br>` into a newline only beside another tag, so
 *    `line<br>line` ran the two lines together there. A bold or a link that
 *    spans the break is closed and reopened on each line.
 *  - Spaces survive. Android collapses a space after a space or at the start
 *    of a line, as a browser would, so those become no-break spaces: every one
 *    at the start of a line, and all but the LAST of a run elsewhere, so a line
 *    still wraps at an ordinary space and starts without an indent.
 *  - A mark inside the same mark is not written again (see `inlineToHtml`).
 *  - An empty list item holds a zero-width space: Android closes an empty item
 *    before it marks it, and the gap after the list went with it.
 *  - A list holding a right-to-left item becomes lines with typed markers. The
 *    library paints list markers off the canvas in a right-to-left paragraph
 *    (1.1.1, both list spans on Android), so an Arabic list would lose its
 *    bullets and its numbers. The whole list changes, because a list split in
 *    two restarts its numbering, and gives up the hanging indent.
 *  - So does a list holding an item with a line break, each line after the
 *    first indented under the item's words. Neither phone draws a break
 *    inside an item: Android gives `line<br>break` a second line but repeats
 *    a numbered item's number on it, and iOS runs the two lines together, or
 *    with tags beside the `<br>` adds an empty item between them.
 */
export declare function richDocToDisplayHtml(doc: RichDoc): string;
/**
 * Walk the token stream into blocks.
 *
 * Everything outside the vocabulary degrades here rather than being rejected:
 * an unknown tag is unwrapped (its text survives), a heading or quote becomes a
 * paragraph, and a nested list is flattened because the native editor does not
 * support nesting either.
 */
export declare function htmlToMarkdown(html: string, opts?: {
    phone?: boolean;
}): string;
/**
 * Every link in a phone editor, in the offsets its selection uses, read from
 * the HTML it hands back (`getHTML`, `onChangeHtml`). The library reports only
 * the link at the caret, and on an iPhone not even that at a link's END: it
 * looks at the character after the caret. The link rules (`linkTarget`) need
 * them all.
 *
 * `text` is the editor's own plain text (`onChangeText`), and it is the
 * proof: the HTML's text, read as the editor lays it out (a `<p>` or `<li>`
 * per paragraph, a `<br>` between blocks an empty one), must be exactly it,
 * or there is no answer (null) rather than a wrong one. Both phones send that
 * text without the zero-width spaces they keep in empty list items, and
 * Android counts its selection without them too; an iPhone counts them, so an
 * empty list item, the one place an iPhone keeps one, gives null as well.
 * Adjacent pieces of one address are one link, as both editors treat them.
 * An address comes back decoded, as the link panel shows it; an iPhone keeps
 * it as written in the attribute.
 * `scripts/richtext-conformance.mjs` checks this against both libraries'
 * parsers.
 */
export declare function phoneEditorLinks(html: string, text: string): LinkSpan[] | null;

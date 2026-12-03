"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.linkTarget = linkTarget;
exports.linkEdit = linkEdit;
const richtext_1 = require("./richtext");
/**
 * What the panel opens with.
 *
 * - A caret touching a link (at its start, inside it, or at its end) edits
 *   that link. When one link ends and another starts at the caret, the one
 *   after the caret wins.
 * - A selection overlapping one or more links widens to cover them all, and
 *   the panel shows the first one's address. Only overlap counts: a
 *   selection that merely ends where a link starts does not touch it.
 * - Otherwise the panel adds a link over the selection, or at the caret.
 */
function linkTarget(text, links, selection) {
    const s = Math.max(0, Math.min(selection.start, selection.end, text.length));
    const e = Math.min(text.length, Math.max(selection.start, selection.end));
    const sorted = links
        .filter((l) => l.start < l.end && l.start >= 0 && l.end <= text.length)
        .slice()
        .sort((a, b) => a.start - b.start);
    const target = (kind, start, end, href) => {
        const words = text.slice(start, end);
        return { kind, start, end, text: words.replace(/\n/g, ' '), href, multiline: words.includes('\n') };
    };
    if (s === e) {
        const link = sorted.find((l) => l.start === s) ?? sorted.find((l) => l.start < s && s <= l.end);
        return link ? target('edit', link.start, link.end, link.href) : target('add', s, s, '');
    }
    const touched = sorted.filter((l) => l.start < e && s < l.end);
    if (touched.length === 0)
        return target('add', s, e, '');
    const start = Math.min(s, touched[0].start);
    const end = Math.max(e, ...touched.map((l) => l.end));
    return target('edit', start, end, touched[0].href);
}
/**
 * The save, from what the person left in the panel, or `null` when the
 * address is not one a link may hold (`isSafeHref`): the panel keeps Save
 * disabled then. Empty words take the address as their words. Line breaks
 * cannot be typed in the panel, so the result is always one line.
 */
function linkEdit(target, input) {
    const href = input.href.trim();
    if (!(0, richtext_1.isSafeHref)(href))
        return null;
    const words = input.text.replace(/[\r\n]+/g, ' ');
    return { start: target.start, end: target.end, text: words.trim() === '' ? href : words, href };
}

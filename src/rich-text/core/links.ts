import { isSafeHref } from './richtext';

/**
 * THE LINK RULES, decided once for both editors.
 *
 * They follow Google Docs, as checked by hand on 2026-12-02
 * (`docs/DESIGN-RICH-TEXT.md`, "Links"). Each editor describes what it holds
 * as plain text with the links in it and the selection, all in UTF-16 offsets
 * into that text, asks `linkTarget` what the link panel opens with, and
 * applies `linkEdit`'s answer with its own engine. Neither editor decides any
 * of this for itself.
 *
 * Offsets are half-open ranges, `start` included and `end` not. A line break
 * between paragraphs or list items is one `\n` in the text.
 */

/** A link in the editor's text. */
export interface LinkSpan {
  start: number;
  end: number;
  href: string;
}

/** The selection; `start === end` is a caret. Either order is accepted. */
export interface TextSelection {
  start: number;
  end: number;
}

/** What the link panel opens with, and the range a save or Remove replaces. */
export interface LinkTarget {
  /** `edit` when a link is touched: the panel says Edit link and offers Remove. */
  kind: 'add' | 'edit';
  start: number;
  end: number;
  /** The words, line breaks written as spaces (the field is one line). */
  text: string;
  /** The first touched link's address, or empty. */
  href: string;
  /** Whether the range crosses a line: saving makes it one line. */
  multiline: boolean;
}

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
export function linkTarget(text: string, links: readonly LinkSpan[], selection: TextSelection): LinkTarget {
  const s = Math.max(0, Math.min(selection.start, selection.end, text.length));
  const e = Math.min(text.length, Math.max(selection.start, selection.end));
  const sorted = links
    .filter((l) => l.start < l.end && l.start >= 0 && l.end <= text.length)
    .slice()
    .sort((a, b) => a.start - b.start);

  const target = (kind: LinkTarget['kind'], start: number, end: number, href: string): LinkTarget => {
    const words = text.slice(start, end);
    return { kind, start, end, text: words.replace(/\n/g, ' '), href, multiline: words.includes('\n') };
  };

  if (s === e) {
    const link = sorted.find((l) => l.start === s) ?? sorted.find((l) => l.start < s && s <= l.end);
    return link ? target('edit', link.start, link.end, link.href) : target('add', s, s, '');
  }

  const touched = sorted.filter((l) => l.start < e && s < l.end);
  if (touched.length === 0) return target('add', s, e, '');
  const start = Math.min(s, touched[0].start);
  const end = Math.max(e, ...touched.map((l) => l.end));
  return target('edit', start, end, touched[0].href);
}

/** What a save writes: one link over the target's range. */
export interface LinkEdit {
  start: number;
  end: number;
  text: string;
  href: string;
}

/**
 * The save, from what the person left in the panel, or `null` when the
 * address is not one a link may hold (`isSafeHref`): the panel keeps Save
 * disabled then. Empty words take the address as their words. Line breaks
 * cannot be typed in the panel, so the result is always one line.
 */
export function linkEdit(target: LinkTarget, input: { text: string; href: string }): LinkEdit | null {
  const href = input.href.trim();
  if (!isSafeHref(href)) return null;
  const words = input.text.replace(/[\r\n]+/g, ' ');
  return { start: target.start, end: target.end, text: words.trim() === '' ? href : words, href };
}

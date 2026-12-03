import { describe, expect, it } from 'vitest';
import { linkEdit, linkTarget, type LinkSpan } from '../../../src/rich-text/core/links';

/*
 * One case per rule in docs/DESIGN-RICH-TEXT.md ("Links"), and the edges
 * around each. Texts are written with the links' places visible:
 *   "see [docs] now" means the link covers "docs".
 */
function at(marked: string, href = 'https://a.test/'): { text: string; links: LinkSpan[] } {
  const links: LinkSpan[] = [];
  let text = '';
  let n = 0;
  for (const part of marked.split(/(\[[^\]]*\])/)) {
    if (part.startsWith('[')) {
      const words = part.slice(1, -1);
      n += 1;
      links.push({ start: text.length, end: text.length + words.length, href: `${href}${n}` });
      text += words;
    } else text += part;
  }
  return { text, links };
}
const caret = (text: string, before: string) => {
  const i = text.indexOf(before);
  if (i < 0) throw new Error(`no "${before}" in "${text}"`);
  return { start: i, end: i };
};

describe('rule 1: a caret touching a link edits it', () => {
  const { text, links } = at('see [docs] now');
  const docs = { kind: 'edit', start: 4, end: 8, text: 'docs', href: 'https://a.test/1', multiline: false };

  it('at its start', () => expect(linkTarget(text, links, caret(text, 'docs'))).toEqual(docs));
  it('inside it', () => expect(linkTarget(text, links, { start: 6, end: 6 })).toEqual(docs));
  it('at its end', () => expect(linkTarget(text, links, caret(text, ' now'))).toEqual(docs));

  it('the link after the caret wins where two touch', () => {
    const two = at('[one][two]');
    expect(linkTarget(two.text, two.links, { start: 3, end: 3 })).toMatchObject({ start: 3, end: 6, href: 'https://a.test/2' });
  });

  it('at the very start and end of the text', () => {
    const edge = at('[a] b [c]');
    expect(linkTarget(edge.text, edge.links, { start: 0, end: 0 })).toMatchObject({ kind: 'edit', text: 'a' });
    expect(linkTarget(edge.text, edge.links, { start: 7, end: 7 })).toMatchObject({ kind: 'edit', text: 'c' });
  });
});

describe('rules 3 and 4: nothing touched adds a link', () => {
  const { text, links } = at('see [docs] now');

  it('a caret away from any link opens an empty panel at the caret', () => {
    expect(linkTarget(text, links, { start: 1, end: 1 })).toEqual({
      kind: 'add', start: 1, end: 1, text: '', href: '', multiline: false,
    });
  });

  it('a caret one character past a link does not touch it', () => {
    expect(linkTarget(text, links, { start: 9, end: 9 })).toMatchObject({ kind: 'add' });
  });

  it('a selection fills the words from what it covers', () => {
    expect(linkTarget(text, links, { start: 9, end: 12 })).toEqual({
      kind: 'add', start: 9, end: 12, text: 'now', href: '', multiline: false,
    });
  });

  it('a selection that ends where a link starts does not touch it', () => {
    expect(linkTarget(text, links, { start: 0, end: 4 })).toMatchObject({ kind: 'add', text: 'see ' });
  });

  it('a selection that starts where a link ends does not touch it', () => {
    expect(linkTarget(text, links, { start: 8, end: 12 })).toMatchObject({ kind: 'add', text: ' now' });
  });
});

describe('rule 2: a selection touching links widens to cover them all', () => {
  it('from inside a link into plain text', () => {
    const { text, links } = at('see [docs] now');
    expect(linkTarget(text, links, { start: 6, end: 12 })).toEqual({
      kind: 'edit', start: 4, end: 12, text: 'docs now', href: 'https://a.test/1', multiline: false,
    });
  });

  it('from plain text into a link', () => {
    const { text, links } = at('see [docs] now');
    expect(linkTarget(text, links, { start: 0, end: 5 })).toMatchObject({ start: 0, end: 8, text: 'see docs' });
  });

  it('wholly inside a link: the whole link', () => {
    const { text, links } = at('see [docs] now');
    expect(linkTarget(text, links, { start: 5, end: 7 })).toMatchObject({ kind: 'edit', start: 4, end: 8 });
  });

  it('across two links, showing the first one\'s address', () => {
    const { text, links } = at('a [bb] c [dd] e');
    // From inside the first to inside the second: "b c d".
    expect(linkTarget(text, links, { start: 3, end: 8 })).toEqual({
      kind: 'edit', start: 2, end: 9, text: 'bb c dd', href: 'https://a.test/1', multiline: false,
    });
  });

  it('a backwards selection reads the same', () => {
    const { text, links } = at('see [docs] now');
    expect(linkTarget(text, links, { start: 12, end: 6 })).toEqual(linkTarget(text, links, { start: 6, end: 12 }));
  });

  it('links given out of order are still taken in order', () => {
    const { text, links } = at('a [bb] c [dd] e');
    expect(linkTarget(text, [...links].reverse(), { start: 3, end: 8 }).href).toBe('https://a.test/1');
  });
});

describe('rule 6: a selection across lines becomes one line', () => {
  it('shows the lines run together with spaces, and says it crosses a line', () => {
    const { text, links } = at('one\ntwo [x]\nthree');
    expect(linkTarget(text, links, { start: 1, end: 12 })).toEqual({
      kind: 'edit', start: 1, end: 12, text: 'ne two x th', href: 'https://a.test/1', multiline: true,
    });
  });
});

describe('characters made of more than one code unit', () => {
  it('a link of an emoji and Arabic with marks keeps them whole', () => {
    const { text, links } = at('قال [بِسْمِ اللَّهِ 👨‍👩‍👧] ثم');
    const t = linkTarget(text, links, caret(text, ' ثم'));
    expect(t.text).toBe('بِسْمِ اللَّهِ 👨‍👩‍👧');
  });
});

describe('selections and links outside the text are clamped or ignored', () => {
  it('does not read past the end', () => {
    const { text } = at('abc');
    expect(linkTarget(text, [{ start: 1, end: 99, href: 'https://x.test' }], { start: 50, end: 60 })).toMatchObject({
      kind: 'add', start: 3, end: 3,
    });
  });
});

describe('the save: rules 5, 7 and the address', () => {
  const { text, links } = at('see [docs] now');
  const t = linkTarget(text, links, { start: 5, end: 5 });

  it('writes the new words and address over the target', () => {
    expect(linkEdit(t, { text: 'guide', href: 'https://b.test' })).toEqual({
      start: 4, end: 8, text: 'guide', href: 'https://b.test',
    });
  });

  it('rule 7: empty words take the address', () => {
    expect(linkEdit(t, { text: '  ', href: ' https://b.test ' })).toMatchObject({ text: 'https://b.test', href: 'https://b.test' });
  });

  it('an address no link may hold saves nothing', () => {
    for (const href of ['javascript:alert(1)', 'JaVaScRiPt:x', '\u0001javascript:x', 'data:text/html,x', 'b.test', '']) {
      expect(linkEdit(t, { text: 'x', href }), href).toBeNull();
    }
  });

  it('line breaks in the words become spaces', () => {
    expect(linkEdit(t, { text: 'a\nb\r\nc', href: 'https://b.test' })?.text).toBe('a b c');
  });
});

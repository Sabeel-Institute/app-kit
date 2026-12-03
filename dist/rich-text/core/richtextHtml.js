"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markdownToHtml = markdownToHtml;
exports.markdownToPhoneEditorHtml = markdownToPhoneEditorHtml;
exports.phoneHtmlToMarkdown = phoneHtmlToMarkdown;
exports.decodeDisplayHref = decodeDisplayHref;
exports.richDocToDisplayHtml = richDocToDisplayHtml;
exports.htmlToMarkdown = htmlToMarkdown;
exports.phoneEditorLinks = phoneEditorLinks;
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
const richtext_1 = require("./richtext");
/** Tags whose CONTENT is dropped as well as the tag. */
const DROP_CONTENT = new Set(['script', 'style', 'head', 'title', 'img']);
/** Tags that become a paragraph boundary. Headings and quotes degrade here. */
const BLOCKISH = new Set([
    'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'section', 'article',
]);
const ENTITIES = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'",
};
function decodeEntities(s) {
    return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body) => {
        const key = body.toLowerCase();
        if (key in ENTITIES)
            return ENTITIES[key];
        if (key.startsWith('#x')) {
            const n = Number.parseInt(key.slice(2), 16);
            return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
        }
        if (key.startsWith('#')) {
            const n = Number.parseInt(key.slice(1), 10);
            return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
        }
        return whole;
    });
}
function encodeEntities(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
// ---------------------------------------------------------------- markdown → HTML
/**
 * `open`, when given, is the marks already open around these nodes, and a mark
 * inside the same mark is not written again. It looks the same, and iOS keys
 * open tags by name: an inner `<i>` closed the outer one's record, so the
 * outer italic's other words came out upright. Only the phone paths pass it;
 * the browser editor keeps the document exactly as parsed.
 */
function inlineToHtml(nodes, open) {
    const wrap = (tag, content) => {
        if (open?.has(tag))
            return inlineToHtml(content, open);
        const inner = inlineToHtml(content, open ? new Set([...open, tag]) : undefined);
        return `<${tag}>${inner}</${tag}>`;
    };
    return nodes
        .map((n) => {
        switch (n.kind) {
            case 'text':
                // A newline inside a paragraph is a soft break the editors express as
                // <br>. Without this a two-line paragraph collapses to one line.
                return encodeEntities(n.text).split('\n').join('<br>');
            case 'bold':
                return wrap('b', n.content);
            case 'italic':
                return wrap('i', n.content);
            case 'link':
                // An attribute value, so its quote has to be escaped as well: a `"` in
                // an address would otherwise end the attribute early.
                return `<a href="${encodeHref(n.href)}">${inlineToHtml(n.content, open)}</a>`;
        }
    })
        .join('');
}
function listToHtml(b, open) {
    const tag = b.kind === 'bullets' ? 'ul' : 'ol';
    return `<${tag}>${b.items.map((i) => `<li>${inlineToHtml(i, open)}</li>`).join('')}</${tag}>`;
}
/** What the BROWSER editor (Lexical) opens with: a soft break is a `<br>`, which it keeps. */
function markdownToHtml(markdown) {
    return (0, richtext_1.parseRich)(markdown)
        .map((b) => (b.kind === 'paragraph' ? `<p>${inlineToHtml(b.content)}</p>` : listToHtml(b)))
        .join('');
}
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
function markdownToPhoneEditorHtml(markdown) {
    const none = new Set();
    return (0, richtext_1.parseRich)(markdown)
        .map((b) => b.kind === 'paragraph'
        ? splitLines(b.content)
            .map((line) => `<p>${inlineToHtml(line, none)}</p>`)
            .join('')
        : // No phone editor keeps a line break inside a list item (Android
            // splits the item there, iOS joins its lines without a space), so
            // the editor opens such an item already split: what it shows is
            // what it saves, on both phones.
            listToHtml({ ...b, items: b.items.flatMap((item) => splitLines(item)) }, none))
        .join('<br>');
}
/**
 * Markdown from a PHONE editor's HTML: what `markdownToPhoneEditorHtml` opens,
 * as the editor hands it back. Lines next to each other are lines of one
 * paragraph; a blank line ends it. So the editor keeps the text's shape as the
 * card draws it: a line typed with one Return stays a line, two make a new
 * paragraph, and a soft break survives an edit on a phone.
 */
function phoneHtmlToMarkdown(html) {
    return htmlToMarkdown(html, { phone: true });
}
/**
 * An address as an attribute value: its quote escaped as well, or a `"` in it
 * would end the attribute early. `decodeDisplayHref` is the inverse.
 */
function encodeHref(href) {
    return encodeEntities(href).replace(/"/g, '&quot;');
}
/**
 * The address a phone hands back when a link is tapped, as it was before
 * `encodeHref`. iOS returns the attribute as written, escapes included, so
 * `?a=1&b=2` would open as `?a=1&amp;b=2`; Android decodes it already, and
 * decoding twice would turn a literal `&amp;` in an address into `&`.
 */
function decodeDisplayHref(href) {
    return href
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
}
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
function richDocToDisplayHtml(doc) {
    const line = (nodes, marker = '') => `<p>${displayInline(marker ? [{ kind: 'text', text: marker }, ...nodes] : nodes, { space: true })}</p>`;
    const block = (b) => {
        if (b.kind === 'paragraph')
            return splitLines(b.content).map((l) => line(l)).join('');
        if (b.items.some((item) => readsRightToLeft(item) || hasLineBreak(item))) {
            return b.items
                .map((item, i) => {
                const marker = b.kind === 'bullets' ? '\u2022 ' : `${i + 1}. `;
                // Lines after the first sit under the item's words, not its marker.
                const under = ' '.repeat(marker.length);
                return splitLines(item)
                    .map((l, n) => line(l, n === 0 ? marker : under))
                    .join('');
            })
                .join('');
        }
        const tag = b.kind === 'bullets' ? 'ul' : 'ol';
        return `<${tag}>${b.items
            .map((i) => `<li>${displayInline(i, { space: true }) || '\u200B'}</li>`)
            .join('')}</${tag}>`;
    };
    return `<html>${doc.map(block).join('<br>')}</html>`;
}
/** A paragraph's inline nodes, one array per line, formatting reopened on each. */
function splitLines(nodes) {
    const lines = [[]];
    const push = (n) => lines[lines.length - 1].push(n);
    for (const n of nodes) {
        const parts = n.kind === 'text'
            ? n.text.split('\n').map((t) => (t ? [{ kind: 'text', text: t }] : []))
            : splitLines(n.content).map((c) => (c.length ? [{ ...n, content: c }] : []));
        parts.forEach((part, i) => {
            if (i > 0)
                lines.push([]);
            part.forEach(push);
        });
    }
    return lines;
}
/**
 * Inline nodes for the display HTML. `state.space` is whether the last
 * character drawn was a space, or the line has only begun, and `state.open`
 * the marks already open. Both carry across nodes: `a ` then a bold ` b` is a
 * run of two spaces, and a bold inside a bold is one bold.
 */
function displayInline(nodes, state) {
    const open = state.open ?? new Set();
    const wrap = (tag, content) => {
        if (open.has(tag))
            return displayInline(content, state);
        const outer = state.open;
        state.open = new Set([...open, tag]);
        const inner = displayInline(content, state);
        state.open = outer;
        return `<${tag}>${inner}</${tag}>`;
    };
    return nodes
        .map((n) => {
        switch (n.kind) {
            case 'text': {
                // A run of spaces at the start of a line is all no-break spaces;
                // elsewhere every one but the last, which stays a place to wrap.
                const out = n.text.replace(/ +/g, (run, at) => at === 0 && state.space ? '\u00A0'.repeat(run.length) : `${'\u00A0'.repeat(run.length - 1)} `);
                if (n.text.length > 0)
                    state.space = n.text.endsWith(' ');
                return encodeEntities(out);
            }
            case 'bold':
                return wrap('b', n.content);
            case 'italic':
                return wrap('i', n.content);
            case 'link':
                return `<a href="${encodeHref(n.href)}">${displayInline(n.content, state)}</a>`;
        }
    })
        .join('');
}
/** Hebrew and the Arabic blocks, presentation forms included, and the RLM and ALM marks. */
const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u200F\u061C]/;
/**
 * Could this item be laid out right to left? A text layout takes a
 * paragraph's direction from its first strong character, and falls back to
 * the phone's own direction when there is none: so an item of digits and
 * punctuation alone ("10:30") is right to left on a phone set to Arabic.
 * Digits and punctuation are neutral; a letter with case is the cheap test for
 * "strongly left-to-right" that needs no Unicode tables on Hermes. An empty
 * item has nothing to lay out.
 */
/** Whether an item's text holds a line break, in any of its nodes. */
function hasLineBreak(nodes) {
    return nodes.some((n) => (n.kind === 'text' ? n.text.includes('\n') : hasLineBreak(n.content)));
}
function readsRightToLeft(nodes) {
    const flat = (ns) => ns.map((n) => (n.kind === 'text' ? n.text : flat(n.content))).join('');
    const text = flat(nodes);
    for (const ch of text) {
        if (RIGHT_TO_LEFT.test(ch))
            return true;
        if (ch.toLowerCase() !== ch.toUpperCase())
            return false;
    }
    return text.trim().length > 0;
}
function tokenize(html) {
    const out = [];
    let i = 0;
    while (i < html.length) {
        const lt = html.indexOf('<', i);
        if (lt < 0) {
            out.push({ t: 'text', text: html.slice(i) });
            break;
        }
        if (lt > i)
            out.push({ t: 'text', text: html.slice(i, lt) });
        const gt = html.indexOf('>', lt);
        if (gt < 0) {
            out.push({ t: 'text', text: html.slice(lt) });
            break;
        }
        const raw = html.slice(lt + 1, gt).trim();
        if (raw.startsWith('!')) {
            i = gt + 1;
            continue; // comment or doctype
        }
        if (raw.startsWith('/')) {
            out.push({ t: 'close', name: raw.slice(1).trim().toLowerCase() });
        }
        else {
            const sp = raw.search(/[\s/]/);
            const name = (sp < 0 ? raw : raw.slice(0, sp)).toLowerCase();
            out.push({ t: 'open', name, attrs: sp < 0 ? '' : raw.slice(sp) });
            // Self-closing or void: emit a matching close so the walker stays simple.
            if (raw.endsWith('/') || name === 'br' || name === 'img' || name === 'hr') {
                out.push({ t: 'close', name });
            }
        }
        i = gt + 1;
    }
    return out;
}
function attr(attrs, name) {
    const m = attrs.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
    return m ? decodeEntities(m[2] ?? m[3] ?? '') : undefined;
}
/**
 * Walk the token stream into blocks.
 *
 * Everything outside the vocabulary degrades here rather than being rejected:
 * an unknown tag is unwrapped (its text survives), a heading or quote becomes a
 * paragraph, and a nested list is flattened because the native editor does not
 * support nesting either.
 */
function htmlToMarkdown(html, opts = {}) {
    const tokens = tokenize(html);
    const blocks = [];
    // Phone mode (`phoneHtmlToMarkdown`): a `<p>` is a LINE, and a paragraph
    // ends only at a blank line, a `<br>` between blocks. `gap` says one stands
    // before the next paragraph; `pDepth` tells a block-level `<br>` from one
    // inside a line.
    const phone = opts.phone === true;
    let gap = true;
    let pDepth = 0;
    // Inline state: a stack of open marks, and the run being built.
    let run = [];
    const marks = [];
    let listKind = null;
    let listItems = [];
    let inItem = false;
    let dropDepth = 0;
    // Inside a <mention> whose `text` attribute we have already emitted. Its own
    // child text duplicates that attribute, so it is skipped — see the open case.
    let mentionDepth = 0;
    // Nesting depth of <ul>/<ol>. A nested list is FLATTENED into the outer
    // one (the native editor does not nest either), so the inner </ul> must
    // not end the list and strand every item after it.
    let listDepth = 0;
    // Depth per inline mark. Lexical emits <b><strong>x</strong></b> for ONE bold
    // run: the inner open must be collapsed AND its close ignored, or the close
    // ends the outer mark early and strands everything after it.
    const markDepth = { bold: 0, italic: 0 };
    const target = () => (marks.length ? marks[marks.length - 1].content : run);
    const pushText = (text) => {
        if (!text)
            return;
        const arr = target();
        const last = arr[arr.length - 1];
        if (last && last.kind === 'text')
            last.text += text;
        else
            arr.push({ kind: 'text', text });
    };
    const closeMark = (kind) => {
        for (let m = marks.length - 1; m >= 0; m -= 1) {
            if (marks[m].kind !== kind)
                continue;
            const done = marks.splice(m)[0];
            const arr = target();
            if (done.kind === 'link') {
                if (done.href && (0, richtext_1.isSafeHref)(done.href)) {
                    arr.push({ kind: 'link', href: done.href, content: done.content });
                }
                else {
                    // Refused scheme: keep the words, drop the link.
                    arr.push(...done.content);
                }
            }
            else {
                // A mark holding a space and then one other mark: the space goes
                // outside, so the two nest whole as `***c***`. Kept inside, it stores
                // as `** *c***`, which reads back with literal asterisks: the parser
                // closes the bold at the first `**` of the `***`. Only this shape;
                // moving spaces elsewhere makes others of that kind. A mark holding
                // only spaces keeps them: those are its content.
                const content = done.content;
                const [first, second] = content;
                if (content.length === 2 &&
                    first.kind === 'text' &&
                    first.text.trim() === '' &&
                    (second.kind === 'bold' || second.kind === 'italic')) {
                    content.shift();
                    pushText(first.text);
                }
                target().push({ kind: done.kind, content });
            }
            return;
        }
    };
    const flushRun = () => {
        while (marks.length)
            closeMark(marks[marks.length - 1].kind);
        const content = run;
        run = [];
        if (content.length === 0)
            return null;
        return content;
    };
    const endBlock = () => {
        const content = flushRun();
        if (!content)
            return false;
        const last = blocks[blocks.length - 1];
        if (phone && !gap && last?.kind === 'paragraph') {
            // The next line of the same paragraph: a soft break between them.
            last.content.push({ kind: 'text', text: '\n' }, ...content);
        }
        else {
            blocks.push({ kind: 'paragraph', content });
        }
        gap = false;
        return true;
    };
    const endList = () => {
        if (listKind && listItems.length) {
            blocks.push({ kind: listKind, items: listItems });
            gap = false;
        }
        listKind = null;
        listItems = [];
        inItem = false;
    };
    for (const tk of tokens) {
        if (mentionDepth > 0) {
            if (tk.t === 'close' && tk.name === 'mention')
                mentionDepth -= 1;
            else if (tk.t === 'open' && tk.name === 'mention')
                mentionDepth += 1;
            continue;
        }
        if (dropDepth > 0) {
            if (tk.t === 'close' && DROP_CONTENT.has(tk.name))
                dropDepth -= 1;
            else if (tk.t === 'open' && DROP_CONTENT.has(tk.name))
                dropDepth += 1;
            continue;
        }
        if (tk.t === 'text') {
            // A no-break space pastes as a space: nobody typed one, and a phone's
            // copied text is full of them (see richDocToDisplayHtml).
            const text = decodeEntities(tk.text).replace(/\u00A0/g, ' ');
            if (text.trim() === '') {
                // Inside a mark, spaces are content: a phone editor hands back
                // `<i> </i>` for an italic space, and dropping it left an empty mark
                // between two words that then ran together.
                if (marks.length > 0 && !/[\n\r]/.test(text)) {
                    pushText(text.replace(/\t/g, ' '));
                    continue;
                }
                // Elsewhere it is the whitespace editors put between tags: one space,
                // so words do not run together, and none at the start of a block.
                if (/[ \t\n]/.test(text) && target().length)
                    pushText(' ');
                continue;
            }
            pushText(text.replace(/[\n\r\t]+/g, ' '));
            continue;
        }
        if (tk.t === 'open') {
            const n = tk.name;
            if (DROP_CONTENT.has(n)) {
                dropDepth += 1;
                continue;
            }
            if (n === 'mention') {
                // THE NATIVE EDITOR'S CHIP, and the one tag whose meaning is not in its
                // text. `react-native-enriched-html` keeps the indicator in an
                // ATTRIBUTE — `<mention text="sara" indicator="@">sara</mention>` — so
                // unwrapping it, which is what any unknown tag gets, dropped the "@"
                // and stored "Cc sara". `extractMentions` scans the stored markdown for
                // /@handle/, so it found nobody, `mentionUids` came out empty and
                // `onCommentWritten` paged nobody. Every native build shipped that, and
                // nothing looked wrong: the popover opened, the chip rendered, the
                // comment posted.
                //
                // Web never had it — Lexical inserts literal "@handle" text and has no
                // mention node — which is the whole reason a browser suite could not
                // see it. Emitting indicator + text here makes both surfaces store the
                // same bytes for the same act, which is what this module is for.
                //
                // The `text` attribute is authoritative and the element's own text
                // duplicates it, so the content is skipped. With no attribute to trust,
                // the content is kept instead: a degraded mention still reads.
                const indicator = attr(tk.attrs, 'indicator') ?? '';
                const label = attr(tk.attrs, 'text') ?? '';
                if (label) {
                    pushText(label.startsWith(indicator) ? label : indicator + label);
                    mentionDepth += 1;
                }
                else {
                    pushText(indicator);
                }
                continue;
            }
            const openMark = (kind) => {
                markDepth[kind] += 1;
                if (markDepth[kind] === 1)
                    marks.push({ kind, content: [] });
            };
            if (n === 'b' || n === 'strong')
                openMark('bold');
            else if (n === 'i' || n === 'em')
                openMark('italic');
            else if (n === 'a')
                marks.push({ kind: 'link', href: attr(tk.attrs, 'href'), content: [] });
            else if (n === 'br') {
                if (phone && pDepth === 0 && listDepth === 0) {
                    // A blank line between blocks: the paragraph before it is done.
                    endBlock();
                    gap = true;
                }
                else
                    pushText('\n');
            }
            else if (n === 'ul' || n === 'ol') {
                if (listDepth === 0) {
                    endBlock();
                    listKind = n === 'ul' ? 'bullets' : 'numbers';
                    listItems = [];
                }
                listDepth += 1;
            }
            else if (n === 'li') {
                if (inItem) {
                    const c = flushRun();
                    if (c)
                        listItems.push(c);
                }
                inItem = true;
            }
            else if (BLOCKISH.has(n)) {
                if (n === 'p')
                    pDepth += 1;
                if (listDepth === 0)
                    endBlock();
            }
            continue;
        }
        // close
        const n = tk.name;
        const shutMark = (kind) => {
            if (markDepth[kind] === 1)
                closeMark(kind);
            markDepth[kind] = Math.max(0, markDepth[kind] - 1);
        };
        if (n === 'b' || n === 'strong')
            shutMark('bold');
        else if (n === 'i' || n === 'em')
            shutMark('italic');
        else if (n === 'a')
            closeMark('link');
        else if (n === 'li') {
            // An item that closes empty is still an item: a phone hands back
            // `<li></li>` for one, and dropping it moved every item after it up.
            // Not when a nested list already ended it: Lexical wraps a nested list
            // in an <li> of its own, which holds no item.
            const c = flushRun();
            if (c)
                listItems.push(c);
            else if (inItem)
                listItems.push([]);
            inItem = false;
        }
        else if (n === 'ul' || n === 'ol') {
            if (inItem) {
                const c = flushRun();
                if (c)
                    listItems.push(c);
                inItem = false;
            }
            listDepth = Math.max(0, listDepth - 1);
            if (listDepth === 0)
                endList();
        }
        else if (BLOCKISH.has(n)) {
            if (n === 'p')
                pDepth = Math.max(0, pDepth - 1);
            // An empty line written as `<p></p>` is a blank line too.
            if (listDepth === 0 && !endBlock() && phone && n === 'p')
                gap = true;
        }
    }
    if (inItem) {
        const c = flushRun();
        if (c)
            listItems.push(c);
    }
    endList();
    endBlock();
    return (0, richtext_1.serializeRich)(blocks);
}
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
function phoneEditorLinks(html, text) {
    let flat = '';
    let started = false;
    let depth = 0;
    let emptyItem = false;
    const itemStarts = [];
    const open = [];
    const links = [];
    const paragraph = () => {
        if (started)
            flat += '\n';
        started = true;
    };
    for (const tok of tokenize(html)) {
        if (tok.t === 'text') {
            if (depth > 0)
                flat += decodeEntities(tok.text).replace(/​/g, '');
            continue;
        }
        const { name } = tok;
        if (tok.t === 'open') {
            if (name === 'p' || name === 'li') {
                paragraph();
                depth++;
                if (name === 'li')
                    itemStarts.push(flat.length);
            }
            else if (name === 'br') {
                if (depth > 0)
                    flat += '\n';
                else
                    paragraph();
            }
            else if (name === 'a') {
                open.push({ start: flat.length, href: attr(tok.attrs, 'href') ?? '' });
            }
        }
        else if (name === 'p' || name === 'li') {
            depth = Math.max(0, depth - 1);
            if (name === 'li' && itemStarts.pop() === flat.length)
                emptyItem = true;
        }
        else if (name === 'a') {
            const a = open.pop();
            if (!a || flat.length === a.start)
                continue;
            // Android writes a link with a mark inside it as one <a> per run.
            const last = links[links.length - 1];
            if (last && last.end === a.start && last.href === a.href)
                last.end = flat.length;
            else
                links.push({ start: a.start, end: flat.length, href: a.href });
        }
    }
    const same = (a) => a.replace(/​/g, '').replace(/ /g, ' ');
    if (emptyItem || same(flat) !== same(text))
        return null;
    return links;
}

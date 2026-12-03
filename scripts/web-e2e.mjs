// app-kit's rich text in a browser: the harness app (harness/), built for
// the web, driven by Playwright, every result read from what Save stored.
//
//   npm run test:web            # builds harness/dist first
//   node scripts/web-e2e.mjs --no-build
//
// The phones are maestro/; the converters are the unit tests. This is the
// browser editor (Lexical), the link panel, the display and the mention list,
// as a person drives them. Each app keeps a short check that the editor is
// wired into it; what the editor does is proved here, once.
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'harness', 'dist');
const args = process.argv.slice(2);
for (const a of args) {
  if (a !== '--no-build') {
    console.error(`Unknown argument ${a}. Usage: node scripts/web-e2e.mjs [--no-build]`);
    process.exit(2);
  }
}
if (!args.includes('--no-build')) {
  const r = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist'], {
    cwd: join(root, 'harness'),
    stdio: 'inherit',
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
if (!existsSync(join(dist, 'index.html'))) {
  console.error('harness/dist has no index.html: build it (drop --no-build)');
  process.exit(2);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join(dist, path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 1100 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

const editor = page.locator('[contenteditable="true"]').first();
const dialog = page.getByRole('dialog');
const address = page.getByPlaceholder('https://…');
const words = page.getByPlaceholder('Text to show');
const button = (name) => page.getByRole('button', { name, exact: true });

/** What Save stored, after the page has it. */
async function saved() {
  return (await page.getByTestId('saved').textContent()) ?? '';
}
async function save() {
  await button('Save').click();
  await page.waitForTimeout(300);
  return saved();
}
/** Open the editor on a fixture, the caret nowhere yet. */
async function load(name) {
  await button(`Load ${name}`).click();
  await editor.waitFor();
  await page.waitForTimeout(400);
}
/** Wait for Lexical to hold `text`, so caret keys act on what is there. */
async function holds(text) {
  await page.waitForFunction(
    (want) => document.querySelector('[contenteditable="true"]')?.innerText.replace(/\s+/g, ' ').trim() === want,
    text,
    { timeout: 15000 },
  );
}
async function settle() {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
async function openPanel() {
  await button('Link').click();
  await address.waitFor({ timeout: 15000 });
  await page.waitForTimeout(300);
}
async function closePanelWith(name) {
  await button(name).click();
  await address.waitFor({ state: 'detached', timeout: 15000 });
}
/** The caret at `offset` characters into the editor's first line. */
async function caretAt(offset) {
  await editor.click();
  await page.keyboard.press('Control+Home');
  for (let i = 0; i < offset; i += 1) await page.keyboard.press('ArrowRight');
  await settle();
}

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });

// ---- typing, marks, lists ---------------------------------------------------
await load('empty');
check('the editor mounts', await editor.isVisible());
await editor.click();
await page.keyboard.type('hello world and 2 * 3 * 4');
await holds('hello world and 2 * 3 * 4');
await page.keyboard.press('Home');
for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
await page.keyboard.down('Shift');
for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowRight');
await page.keyboard.up('Shift');
await button('Bold').click();
await page.waitForFunction(
  () =>
    [...(document.querySelector('[contenteditable="true"]')?.querySelectorAll('*') ?? [])].some(
      (el) => el.textContent === 'world' && Number(getComputedStyle(el).fontWeight) >= 600,
    ),
  undefined,
  { timeout: 15000 },
);
await settle();
check('an active mark reports its state to a screen reader', (await button('Bold').getAttribute('aria-pressed')) === 'true');
const fonts = await page.evaluate(() => {
  const es = getComputedStyle(document.querySelector('[contenteditable="true"]'));
  return { family: es.fontFamily, size: es.fontSize };
});
check('the editor draws in a sans font at the body size', !/(^|,)\s*"?(times|serif)/i.test(fonts.family) && fonts.size === '15px', JSON.stringify(fonts));
await page.keyboard.press('End');
await page.waitForFunction(() => window.getSelection()?.isCollapsed === true, undefined, { timeout: 15000 });
await page.keyboard.press('Enter');
await button('Bullet list').click();
await page.waitForFunction(
  () => (document.querySelector('[contenteditable="true"]')?.innerText ?? '').includes('\n'),
  undefined,
  { timeout: 15000 },
);
await page.keyboard.type('first');
await page.keyboard.press('Shift+Enter');
await page.keyboard.type('second');
await page.keyboard.press('Enter');
await page.keyboard.press('Enter');
await button('Italic').click();
await page.keyboard.type('slanted');
const typed = await save();
check('bold is stored as markdown', typed.includes('**world**'), typed);
check('italic is stored as markdown', typed.includes('*slanted*'), typed);
check('a literal asterisk is escaped', typed.includes('2 \\* 3'), typed);
check('Shift+Enter in a list item starts a new item', typed.includes('- first\n- second'), typed);
check('no HTML reaches storage', !/[<>]/.test(typed), typed);

// ---- byte for byte across reloads -------------------------------------------
let previous = typed;
let stable = true;
for (let cycle = 1; cycle <= 2; cycle += 1) {
  await page.reload({ waitUntil: 'networkidle' });
  await editor.waitFor();
  await page.waitForTimeout(600);
  const again = await save();
  if (again !== previous) stable = false;
  previous = again;
}
check('byte-identical after two reload-and-resave cycles', stable, JSON.stringify(previous));

await load('rich');
await editor.click();
await page.keyboard.press('End');
await page.keyboard.type('x');
await page.keyboard.press('Backspace');
const rich = await save();
check(
  'every element of the vocabulary survives an edit untouched',
  (await page.getByTestId('saved-state').textContent()) === 'Saved as opened',
  JSON.stringify(rich),
);

// ---- the display ------------------------------------------------------------
const display = page.getByTestId('display');
check('the display draws the saved list markers', (await display.getByText('•').count()) >= 2 && (await display.getByText('2.').count()) === 1);
const gap = await display.evaluate((el) => {
  const blocks = [...el.querySelectorAll('[dir], div')].filter((d) => d.textContent?.startsWith('Plain'));
  const first = blocks[blocks.length - 1];
  const next = first?.nextElementSibling;
  return first && next ? next.getBoundingClientRect().top - first.getBoundingClientRect().bottom : -1;
});
check('a paragraph break draws a blank line', gap >= 15, String(gap));
await load('arabic');
await save();
// Where the words land, not which style says so: a browser lays out the
// direction itself, and a list row's marker has to follow it.
const sides = await display.evaluate((el) => {
  const box = el.getBoundingClientRect();
  const at = (start) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (!walk.currentNode.textContent.startsWith(start)) continue;
      const r = document.createRange();
      r.selectNodeContents(walk.currentNode);
      const rect = r.getBoundingClientRect();
      return { left: rect.left - box.left, right: box.right - rect.right, mid: (rect.left + rect.right) / 2, top: rect.top, bottom: rect.bottom };
    }
    return null;
  };
  const item = at('عنصر');
  const bullet = [...el.querySelectorAll('div')]
    .filter((d) => d.textContent === '•')
    .map((d) => d.getBoundingClientRect())
    .find((b) => item && (b.top + b.bottom) / 2 > item.top && (b.top + b.bottom) / 2 < item.bottom);
  return { arabic: at('مرحبا'), english: at('An English'), item, bulletX: bullet ? (bullet.left + bullet.right) / 2 : null };
});
check('an Arabic paragraph sits at the right edge', !!sides.arabic && sides.arabic.right < 4 && sides.arabic.left > 40, JSON.stringify(sides.arabic));
check('an English one beside it at the left', !!sides.english && sides.english.left < 4, JSON.stringify(sides.english));
check('an Arabic list item keeps its bullet on its right', !!sides.item && sides.bulletX !== null && sides.bulletX > sides.item.mid, JSON.stringify(sides));

// ---- a line break inside a list item ----------------------------------------
await load('itembreak');
await editor.click();
await page.keyboard.press('Control+End');
await page.keyboard.type('x');
await page.keyboard.press('Backspace');
const split = await save();
check('an old item with a line break displays, and a browser save keeps it', split === '- word\n  meaning\n- next', JSON.stringify(split));

// ---- paste ------------------------------------------------------------------
await load('empty');
await editor.click();
await page.evaluate(() => {
  const el = document.querySelector('[contenteditable="true"]');
  const dt = new DataTransfer();
  dt.setData(
    'text/html',
    '<h1>Heading</h1><p><u>under</u> and <b>bold</b> and <a href="https://ok.test">a link</a></p>' +
      '<ul><li>kept</li></ul><table><tr><td>cell</td></tr></table><img src="x.png"><scr' + 'ipt>alert(1)</scr' + 'ipt>',
  );
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
await page.waitForTimeout(500);
const pasted = await save();
check('a rich paste is reduced to the vocabulary', !/[<>#]/.test(pasted), pasted);
check('the paste kept its words, bold, link and list item', ['Heading', '**bold**', '[a link](https://ok.test)', '- kept', 'cell'].every((w) => pasted.includes(w)), pasted);
check('the paste dropped the script', !pasted.includes('alert(1)'), pasted);

// ---- mentions ---------------------------------------------------------------
await load('empty');
await editor.click();
await page.keyboard.type('please review this');
await page.keyboard.press('Home');
for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
await page.keyboard.type(' @sa');
await page.waitForTimeout(600);
const rows = page.getByRole('button', { name: /^Mention / });
check('the mention list opens mid-text', (await rows.count()) > 0);
const covered = await page.evaluate(() =>
  [...document.querySelectorAll('[aria-label^="Mention "]')].filter((row) => {
    const r = row.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !(hit && (row === hit || row.contains(hit) || hit.contains(row)));
  }).length,
);
check('no mention row is painted over', covered === 0, String(covered));
if (await rows.count()) await rows.first().click();
await page.waitForTimeout(300);
const mentioned = await save();
check('the picked person is written as their handle, where the caret was', mentioned.startsWith('please @sara') && mentioned.endsWith('review this'), mentioned);

// ---- links (#172: the rules Google Docs follows) -------------------------------
await load('empty');
await editor.click();
await page.keyboard.type('see the docs');
await page.keyboard.down('Shift');
for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowLeft');
await page.keyboard.up('Shift');
await openPanel();
check('the link panel is a dialog', (await dialog.count()) === 1);
check('a selection opens Add a link', (await dialog.getByText('Add a link', { exact: true }).count()) === 1);
check('the selected words prefill the text', (await words.inputValue()) === 'docs', await words.inputValue());
check('with exactly one Cancel', (await dialog.getByRole('button', { name: 'Cancel', exact: true }).count()) === 1);
check('Add link waits for an address', (await button('Add link').getAttribute('aria-disabled')) === 'true');
await address.fill('javascript:alert(1)');
await page.waitForTimeout(200);
check('and refuses one the display would drop', (await button('Add link').getAttribute('aria-disabled')) === 'true');
await address.fill('https://ok.test/page');
await closePanelWith('Add link');
const linked = await save();
check('the link is stored over the selected words', linked === 'see the [docs](https://ok.test/page)', linked);

async function editAt(offset) {
  await caretAt(offset);
  await openPanel();
  return {
    title: (await dialog.getByText('Edit link', { exact: true }).count()) === 1 ? 'Edit link' : 'Add a link',
    href: await address.inputValue(),
    text: await words.inputValue(),
  };
}
const fromInside = await editAt('see the do'.length);
check('the caret inside a link opens Edit link, with its address and words', fromInside.title === 'Edit link' && fromInside.href === 'https://ok.test/page' && fromInside.text === 'docs', JSON.stringify(fromInside));
await button('Cancel').click();
await address.waitFor({ state: 'detached' });
const fromEnd = await editAt('see the docs'.length);
check('so does the caret at its end', fromEnd.title === 'Edit link' && fromEnd.text === 'docs', JSON.stringify(fromEnd));
await address.fill('https://ok.test/v2');
await words.fill('the documents');
await closePanelWith('Save link');
const edited = await save();
check('Save link changes that link in place', edited === 'see the [the documents](https://ok.test/v2)', edited);

await caretAt('see the th'.length);
await page.keyboard.down('Shift');
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
await page.keyboard.up('Shift');
await openPanel();
check('part of a link selected opens Edit link over the whole link', (await dialog.getByText('Edit link', { exact: true }).count()) === 1 && (await words.inputValue()) === 'the documents', await words.inputValue());
await closePanelWith('Remove link');
const unlinked = await save();
check('Remove link keeps the words and takes the link off', unlinked === 'see the the documents', unlinked);

await load('link');
await caretAt('see the documents'.length);
await page.keyboard.type('X');
await caretAt('see '.length);
await page.keyboard.type('Y');
const edges = await save();
check('typing at either edge of a link stays plain', edges === 'see Y[the documents](https://ok.test/d)X here', edges);

await load('empty');
await editor.click();
await page.keyboard.type('one ·  · two');
await page.keyboard.press('End');
for (let i = 0; i < ' · two'.length; i += 1) await page.keyboard.press('ArrowLeft');
await openPanel();
check('a caret outside any link opens Add a link', (await dialog.getByText('Add a link', { exact: true }).count()) === 1);
await address.fill('https://ok.test/mid');
await words.fill('mid');
await closePanelWith('Add link');
const atCaret = await save();
check('a link added at a caret links its own words only', atCaret === 'one · [mid](https://ok.test/mid) · two', atCaret);

check('no page errors', errors.length === 0, errors.join(' | '));
mkdirSync(join(root, 'shots'), { recursive: true });
await page.screenshot({ path: join(root, 'shots', 'web-e2e.png'), fullPage: true });
await browser.close();
server.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.error(`FAILED: ${failed.map((f) => f.name).join('; ')}`);
  process.exit(1);
}


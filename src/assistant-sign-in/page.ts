/**
 * The sign-in page: one HTML document outside any app and its theme, so the
 * brand's colours are written out (the `sabeel-brand` skill has them).
 */
import type { SignInWords } from '.';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A value written into the page's script: JSON that cannot close the script element. */
const inScript = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

/** The document. `body` and `script` are HTML made here; `refused` is a sentence to show instead. */
export function page(title: string, content: { body: string; script: string } | { refused: string }): string {
  const { body, script } = 'refused' in content ? { body: `<p class="err">${esc(content.refused)}</p>`, script: '' } : content;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>
body{margin:0;background:#F6EBDD;color:#3A2F28;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:440px;margin:8vh auto;padding:0 16px}h1{font-size:22px;margin:0 0 12px}
.card{overflow-wrap:anywhere;background:#FBF6F0;border:1px solid #DFD1C1;border-radius:12px;padding:20px}
button,a.btn{display:block;box-sizing:border-box;text-align:center;text-decoration:none;background:#83114F;color:#F9F2E9;border:0;border-radius:8px;padding:12px 16px;font-size:16px;width:100%;cursor:pointer;margin-top:12px}
.alt{background:#FBF6F0;color:#83114F;border:1px solid #83114F}button:disabled{opacity:.5}
.hint{color:#6A5748;font-size:14px;margin-top:12px}.err{color:#A32218}
textarea{width:100%;box-sizing:border-box;font:13px/1.4 ui-monospace,monospace;padding:8px;border:1px solid #C9B7A7;border-radius:8px;background:#fff;color:#3A2F28;margin-top:8px}
</style></head><body><main><div class="card"><h1>${esc(title)}</h1>${body}</div></main>${script}</body></html>`;
}

export const signInPanel = (who: string, warning: string | null, words: SignInWords) =>
  `<div id="signin"><p><b>${esc(who)}</b> ${esc(words.asks)}</p>${warning ? `
<p class="err"><b>${esc(warning)}</b></p>` : ''}
${words.notes.map((note) => `<p class="hint">${esc(note)}</p>`).join('\n')}
<button id="go">Sign in with Google</button><p id="msg" class="hint err"></p></div>`;

export const donePanel = ({ noun, power }: SignInWords) => `
<div id="done" hidden><p>You're signed in. One last step, depending on where your ${esc(noun)} runs:</p>
<div id="here"><p class="hint"><b>It is on this device:</b></p><a id="back" class="btn">Return to my ${esc(noun)}</a></div>
<div id="elsewhere"><p class="hint"><b>It runs on another computer</b> (for example, you're on your phone, controlling a session on your computer): copy this line and paste it to your ${esc(noun)}.</p>
<textarea id="line" rows="4" readonly></textarea><button id="copy" class="alt">Copy for my ${esc(noun)}</button><p id="copied" class="hint"></p></div>
<p id="once" class="hint"><b>Never send this line to a person.</b> Whoever has it can ${esc(power)}. It works once, for five minutes, and belongs only in the ${esc(noun)} you are connecting yourself.</p></div>`;

export function signInScript(o: { params: object; firebase: object; emailDomain: string; authEmulatorPort?: string; noun: string }): string {
  return `<script src="https://www.gstatic.com/firebasejs/12.0.0/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/12.0.0/firebase-auth-compat.js"></script>
<script>
const params = ${inScript(o.params)};
const noun = ${inScript(o.noun)};
// NAMED, not the default app: this page has the app's own address, and signing
// the default app out here would sign out a tab of the app open beside it.
const auth = firebase.initializeApp(${inScript(o.firebase)}, 'mcp').auth();
${o.authEmulatorPort ? `auth.useEmulator('http://' + location.hostname + ':' + ${inScript(o.authEmulatorPort)});` : ''}
const $ = (id) => document.getElementById(id);
const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const provider = new firebase.auth.GoogleAuthProvider();
provider.setCustomParameters({ hd: ${inScript(o.emailDomain)}, prompt: 'select_account' });
// A popup where the browser allows one; a full-page redirect where it does
// not (in-app browsers, some phones), which comes back to this same page.
auth.getRedirectResult().then((r) => r.user && finish(r.user)).catch((e) => show(e));
function show(e) { $('msg').textContent = e.message || String(e); $('go').disabled = false; }
$('go').onclick = async () => {
  $('go').disabled = true; $('msg').textContent = '';
  try {
    const cred = await auth.signInWithPopup(provider);
    await finish(cred.user);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
      await auth.signInWithRedirect(provider); return;
    }
    show(e);
  }
};
async function finish(user) {
  $('go').disabled = true;
  try {
    const idToken = await user.getIdToken();
    // Kept no longer than it is needed, whatever the answer to it is.
    await auth.signOut();
    const r = await fetch(location.pathname.replace(/authorize$/, 'approve'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, idToken }),
    });
    const out = await r.json();
    if (!r.ok) throw new Error(out.error_description || 'Could not connect.');
    if (out.goes === 'site') { location.href = out.redirect; return; }
    $('signin').hidden = true; $('done').hidden = false;
    $('back').href = out.redirect; $('line').value = out.redirect;
    // An app on this device is opened, with the button left for a prompt dismissed by mistake.
    if (out.goes === 'app') { $('elsewhere').hidden = true; $('once').hidden = true; location.href = out.redirect; return; }
    // On a phone the assistant is almost always elsewhere: the copy box first.
    if (phone) $('done').insertBefore($('elsewhere'), $('here'));
  } catch (e) { show(e); }
}
$('copy').onclick = async () => {
  $('line').select();
  try { await navigator.clipboard.writeText($('line').value); $('copied').textContent = 'Copied. Paste it to your ' + noun + '.'; }
  catch { $('copied').textContent = 'Select the text above and copy it.'; }
};
</script>`;
}

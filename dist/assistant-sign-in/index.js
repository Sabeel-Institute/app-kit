"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redirectTarget = redirectTarget;
exports.assistantSignIn = assistantSignIn;
/**
 * Signing an AI assistant in to an app's MCP server: MCP's own authorization
 * (OAuth 2.1 with PKCE and dynamic client registration), which Claude, ChatGPT
 * and the coding agents run by themselves. Runs in the app's Cloud Function.
 *
 * - `/oauth/authorize` is the institute's Google sign-in; the app's sign-in
 *   gates apply as they do on its website. After it, an assistant on the web
 *   gets the person sent back to it. One waiting on this computer's 127.0.0.1
 *   gets them sent there, or, when it runs on another computer than the
 *   browser, a line to copy back: the page offers both.
 * - ANY ASSISTANT MAY CONNECT, AND THE PAGE SAYS WHERE THE KEY WILL GO.
 *   Google proves who is signing in, not who asked: the code goes to whoever
 *   started the sign-in, and registration is open, as the protocol has it. So
 *   the page names a web assistant by its address, never by the name it gave
 *   itself, and says plainly when that address is not one we know
 *   (`ASSISTANT_HOSTS`). A site calling itself Claude reads as the site it is.
 * - Nothing is stored that is not needed. A registration is not stored: its
 *   id carries its redirect addresses. A code lives five minutes and a token
 *   its lifetime, each kept only as a hash, with `expireAt`, which the app's
 *   Firestore TTL policies delete on.
 * - WHAT IS STORED AND WHAT A CLIENT HOLDS OUTLIVE A DEPLOY: the client id
 *   (`c1.…`), `mcpTokens/{sha256}` and its fields. People stay connected for
 *   months on them, so a change here reads what the last version wrote
 *   (docs/DESIGN-ASSISTANT-SIGN-IN.md, "What existing connections hold").
 */
const node_crypto_1 = require("node:crypto");
const page_1 = require("./page");
// ------------------------------------------------------------------- lifetimes
const ACCESS_TTL_MS = 3600 * 1000;
const REFRESH_TTL_MS = 90 * 24 * 3600 * 1000;
const CODE_TTL_MS = 5 * 60 * 1000;
/**
 * How long a refresh token still answers once it has been used. An assistant
 * calls several tools at once, so after an hour two of its calls refresh with
 * the same token; and an answer can be lost on the way. With the token gone at
 * its first use, the slower call, or the lost answer, meant signing in again.
 */
const REFRESH_REUSE_MS = 2 * 60 * 1000;
const CODES = 'mcpCodes';
const TOKENS = 'mcpTokens';
const sha = (s) => (0, node_crypto_1.createHash)('sha256').update(s).digest('hex');
const newSecret = () => (0, node_crypto_1.randomBytes)(32).toString('base64url');
/** When a stored secret stops working, twice: a number for the checks, and `expireAt` for the TTL policy that deletes it. */
const expiry = (ms) => {
    const at = Date.now() + ms;
    return { expiresAt: at, expireAt: new Date(at) };
};
const encodeClient = (c) => `c1.${Buffer.from(JSON.stringify(c)).toString('base64url')}`;
function decodeClient(id) {
    if (!id.startsWith('c1.') || id.length > 4000)
        return null;
    try {
        const c = JSON.parse(Buffer.from(id.slice(3), 'base64url').toString('utf8'));
        return Array.isArray(c.r) && typeof c.n === 'string' ? c : null;
    }
    catch {
        return null;
    }
}
/** The web assistants known by name, by the host of their callback. Any other is shown by its address, with a warning. */
const ASSISTANT_HOSTS = {
    'claude.ai': 'Claude',
    'claude.com': 'Claude',
    'chatgpt.com': 'ChatGPT',
};
/**
 * Desktop apps that take a sign-in back through an address of their own
 * (`cursor://…`) instead of a port on the machine. Listed, not allowed by
 * shape: the page follows this address, and `javascript:` has that shape too.
 */
const APP_SCHEMES = {
    'cursor:': 'Cursor',
    'vscode:': 'VS Code',
    'vscode-insiders:': 'VS Code',
    'windsurf:': 'Windsurf',
};
const isLoopback = (u) => u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
/** Where a code to this address would go; null when it is no place for one: not encrypted, or not an address. */
function redirectTarget(uri) {
    if (typeof uri !== 'string' || !URL.canParse(uri))
        return null;
    const u = new URL(uri);
    if (isLoopback(u))
        return { kind: 'computer' };
    if (Object.hasOwn(APP_SCHEMES, u.protocol))
        return { kind: 'app', name: APP_SCHEMES[u.protocol] };
    // `claude.ai@evil.example` is evil.example; nothing honest is written so.
    if (u.protocol !== 'https:' || u.username || u.password)
        return null;
    return { kind: 'site', host: u.host, name: Object.hasOwn(ASSISTANT_HOSTS, u.host) ? ASSISTANT_HOSTS[u.host] : null };
}
/** An address with its port left out: a program on a computer takes whichever is free when it asks (RFC 8252, 7.3). */
const portless = (uri) => {
    const u = new URL(uri);
    u.port = '';
    return u.href;
};
/**
 * A name a program gave itself, made safe to stand inside our sentence: no
 * quotation mark to close ours with, no invisible character to turn the rest
 * of it round, and no longer than a name.
 */
const plainName = (s) => s
    .replace(/[\p{C}\p{Zl}\p{Zp}"“”„«»]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40) || 'nothing';
/** Who is asking, said so that a site's own word for itself is never taken for who it is. */
function asking(r, words) {
    if (r.target.kind === 'computer')
        return { who: `A program on a computer that calls itself “${plainName(r.calledItself)}”`, warning: null };
    if (r.target.kind === 'app')
        return { who: `${r.target.name}, on this device,`, warning: null };
    if (r.target.name)
        return { who: `${r.target.name} (${r.target.host})`, warning: null };
    return {
        who: `The website ${r.target.host}`,
        warning: `We do not know ${r.target.host}. Continue only if you were just connecting an ${words.noun} there yourself: signing in lets that website ${words.power}.`,
    };
}
/** A body's fields, whatever was sent. */
const fields = (body) => (body && typeof body === 'object' ? body : {});
function assistantSignIn(options) {
    const { words, scope } = options;
    const token = (secret) => options.db().collection(TOKENS).doc(sha(String(secret ?? '')));
    const code = (secret) => options.db().collection(CODES).doc(sha(String(secret ?? '')));
    function register(req, res) {
        const { redirect_uris: asked, client_name: called } = fields(req.body);
        // A client may list addresses for several of its surfaces; only the ones a
        // code could go to are registered, and one with none is refused.
        const uris = Array.isArray(asked) && asked.length <= 10 ? asked.filter((u) => redirectTarget(u) !== null) : [];
        if (uris.length === 0) {
            res.status(400).json({
                error: 'invalid_redirect_uri',
                error_description: 'Give an https address, or one on the person’s own computer (http://127.0.0.1).',
            });
            return;
        }
        const name = typeof called === 'string' ? called.slice(0, 80) : `An ${words.noun}`;
        res.status(201).json({
            client_id: encodeClient({ r: uris, n: name }),
            client_id_issued_at: Math.floor(Date.now() / 1000),
            client_name: name,
            redirect_uris: uris,
            token_endpoint_auth_method: 'none',
            grant_types: ['authorization_code', 'refresh_token'],
            response_types: ['code'],
        });
    }
    /** The request an authorize page carries, checked against the client it names; or what is wrong with it. */
    function authRequest(p) {
        const clientId = String(p.client_id ?? '');
        const redirectUri = String(p.redirect_uri ?? '');
        const client = decodeClient(clientId);
        if (!client)
            return `This ${words.noun} is not registered. Ask it to connect again.`;
        const target = redirectTarget(redirectUri);
        const registered = client.r.includes(redirectUri) ||
            (target?.kind === 'computer' && client.r.some((r) => redirectTarget(r)?.kind === 'computer' && portless(r) === portless(redirectUri)));
        if (!target || !registered)
            return `This ${words.noun} asked to return somewhere it did not register.`;
        if (p.response_type !== undefined && p.response_type !== 'code')
            return 'Unsupported response type.';
        if (p.code_challenge_method !== 'S256' || typeof p.code_challenge !== 'string' || !p.code_challenge) {
            return `This ${words.noun} did not send a PKCE challenge.`;
        }
        return { clientId, redirectUri, challenge: p.code_challenge, state: String(p.state ?? ''), calledItself: client.n, target };
    }
    function authorizePage(req, res) {
        res.set('Cache-Control', 'no-store');
        res.set('X-Frame-Options', 'DENY');
        res.set('Referrer-Policy', 'no-referrer');
        const r = authRequest(req.query);
        if (typeof r === 'string') {
            res.status(400).send((0, page_1.page)('Cannot connect', { refused: r }));
            return;
        }
        const { who, warning } = asking(r, words);
        res.send((0, page_1.page)(words.heading, {
            body: (0, page_1.signInPanel)(who, warning, words) + (0, page_1.donePanel)(words),
            script: (0, page_1.signInScript)({
                params: { client_id: r.clientId, redirect_uri: r.redirectUri, code_challenge: r.challenge, state: r.state },
                firebase: options.firebase,
                emailDomain: options.emailDomain,
                authEmulatorPort: options.authEmulatorPort,
                noun: words.noun,
            }),
        }));
    }
    /** The signed-in person agrees: a single-use code for the assistant that asked. */
    async function approve(req, res) {
        const body = fields(req.body);
        const r = authRequest({ ...body, code_challenge_method: 'S256' });
        if (typeof r === 'string') {
            res.status(400).json({ error: 'invalid_request', error_description: r });
            return;
        }
        let uid;
        try {
            uid = await options.verify(String(body.idToken ?? ''));
        }
        catch {
            res.status(401).json({ error: 'access_denied', error_description: 'Sign-in failed. Try again.' });
            return;
        }
        const refused = await options.refusal(uid);
        if (refused !== null) {
            res.status(403).json({ error: 'access_denied', error_description: refused });
            return;
        }
        const secret = newSecret();
        await code(secret).set({ uid, clientId: r.clientId, redirectUri: r.redirectUri, challenge: r.challenge, ...expiry(CODE_TTL_MS) });
        const to = new URL(r.redirectUri);
        to.searchParams.set('code', secret);
        if (r.state)
            to.searchParams.set('state', r.state);
        res.json({ redirect: to.toString(), goes: r.target.kind });
    }
    // ------------------------------------------------------------------- tokens
    /**
     * A new access and refresh token for `uid`, stored hashed. The refresh token
     * `used` to get them ends shortly, in the same write, so a failure before it
     * leaves the assistant with one that still works.
     */
    async function issue({ uid, clientId }, used) {
        const access = newSecret();
        const refresh = newSecret();
        const batch = options.db().batch();
        batch.set(token(access), { uid, clientId, kind: 'access', ...expiry(ACCESS_TTL_MS) });
        batch.set(token(refresh), { uid, clientId, kind: 'refresh', ...expiry(REFRESH_TTL_MS) });
        // Never later than it already ended: used again, it is not renewed.
        if (used)
            batch.update(used.ref, expiry(Math.min(REFRESH_REUSE_MS, used.expiresAt - Date.now())));
        await batch.commit();
        return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL_MS / 1000, refresh_token: refresh, scope };
    }
    /** Read a sign-in code and delete it in one transaction: single use. */
    const takeCode = (secret) => {
        const ref = code(secret);
        return options.db().runTransaction(async (tx) => {
            const s = await tx.get(ref);
            if (s.exists)
                tx.delete(ref);
            return s.data();
        });
    };
    async function tokenEndpoint(req, res) {
        const b = fields(req.body);
        res.set('Cache-Control', 'no-store');
        const fail = (error, description) => void res.status(400).json({ error, error_description: description });
        let found;
        let used = null;
        if (b.grant_type === 'authorization_code') {
            const c = await takeCode(b.code);
            if (!c || c.expiresAt < Date.now())
                return fail('invalid_grant', 'The code is unknown or expired. Sign in again.');
            if (c.clientId !== b.client_id || c.redirectUri !== b.redirect_uri)
                return fail('invalid_grant', 'The code was issued to another client.');
            if ((0, node_crypto_1.createHash)('sha256').update(String(b.code_verifier ?? '')).digest('base64url') !== c.challenge) {
                return fail('invalid_grant', 'PKCE verification failed.');
            }
            found = c;
        }
        else if (b.grant_type === 'refresh_token') {
            const ref = token(b.refresh_token);
            const refresh = (await ref.get()).data();
            if (!refresh || refresh.kind !== 'refresh' || refresh.expiresAt < Date.now())
                return fail('invalid_grant', 'Sign in again.');
            if (b.client_id && refresh.clientId !== b.client_id)
                return fail('invalid_grant', 'The token was issued to another client.');
            found = refresh;
            used = { ref, expiresAt: refresh.expiresAt };
        }
        else {
            return fail('unsupported_grant_type', 'Use authorization_code or refresh_token.');
        }
        const refused = await options.refusal(found.uid);
        if (refused !== null)
            return fail('invalid_grant', refused);
        res.json(await issue(found, used));
    }
    return {
        async handle(req, res, base) {
            const path = req.path.replace(/\/+$/, '');
            const get = req.method === 'GET';
            const post = req.method === 'POST';
            if (get && path.startsWith('/.well-known/oauth-protected-resource')) {
                res.json({ resource: `${base}/mcp`, authorization_servers: [base], bearer_methods_supported: ['header'], resource_name: options.name });
            }
            else if (get && path.startsWith('/.well-known/oauth-authorization-server')) {
                res.json({
                    issuer: base,
                    authorization_endpoint: `${base}/oauth/authorize`,
                    token_endpoint: `${base}/oauth/token`,
                    registration_endpoint: `${base}/oauth/register`,
                    response_types_supported: ['code'],
                    grant_types_supported: ['authorization_code', 'refresh_token'],
                    code_challenge_methods_supported: ['S256'],
                    token_endpoint_auth_methods_supported: ['none'],
                    scopes_supported: [scope],
                });
            }
            else if (post && path === '/oauth/register')
                register(req, res);
            else if (get && path === '/oauth/authorize')
                authorizePage(req, res);
            else if (post && path === '/oauth/approve')
                await approve(req, res);
            else if (post && path === '/oauth/token')
                await tokenEndpoint(req, res);
            else
                return false;
            return true;
        },
        async person(req) {
            const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/i.exec(req.get('authorization') ?? '');
            if (!m)
                return null;
            const t = (await token(m[1]).get()).data();
            return t && t.kind === 'access' && t.expiresAt > Date.now() ? t.uid : null;
        },
        challenge: (base) => `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`,
    };
}

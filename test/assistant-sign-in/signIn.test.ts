import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assistantSignIn, redirectTarget, type SignInDb, type SignInRequest, type SignInResponse } from '../../src/assistant-sign-in';

const BASE = 'https://app.example';
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Firestore as far as this uses it: documents by path, copied in and out. */
function memory() {
  const docs = new Map<string, object>();
  let reads = 0;
  type R = { path: string; get(): Promise<{ exists: boolean; data(): object | undefined }>; set(data: object): Promise<void> };
  const ref = (path: string): R => ({
    path,
    get: async () => {
      reads += 1;
      const found = docs.get(path);
      return { exists: found !== undefined, data: () => found && structuredClone(found) };
    },
    set: async (data) => void docs.set(path, structuredClone(data)),
  });
  const db: SignInDb = {
    collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }),
    runTransaction: (run) => run({ get: (r) => r.get(), delete: (r) => docs.delete((r as R).path) }),
    batch: () => {
      const writes: (() => void)[] = [];
      return {
        set: (r, data) => writes.push(() => docs.set((r as R).path, structuredClone(data))),
        update: (r, data) => writes.push(() => docs.set((r as R).path, { ...docs.get((r as R).path), ...data })),
        commit: async () => writes.forEach((write) => write()),
      };
    },
  };
  return { db, docs, reads: () => reads };
}

/** An app with one person, `mona`, whom `off` keeps out. */
function app() {
  const store = memory();
  const off = new Set<string>();
  const signIn = assistantSignIn({
    name: 'Example App',
    scope: 'example',
    words: {
      heading: 'Connect your agent to the app',
      noun: 'agent',
      asks: 'is asking to use Example App as you.',
      notes: ['Only members can connect one.'],
      power: 'act as you',
    },
    firebase: { apiKey: 'k', projectId: 'p' },
    emailDomain: 'example.org',
    db: () => store.db,
    verify: async (idToken) => {
      if (!idToken.startsWith('id:')) throw new Error('not one');
      return idToken.slice(3);
    },
    refusal: async (uid) => (off.has(uid) ? 'This account is off.' : null),
  });
  const call = async (method: string, path: string, { body, query = {} }: { body?: unknown; query?: object } = {}) => {
    const out = { status: 200, headers: {} as Record<string, string>, body: undefined as unknown };
    const res: SignInResponse = {
      status: (code) => { out.status = code; return res; },
      set: (header, value) => void (out.headers[header] = value),
      json: (value) => void (out.body = value),
      send: (value) => void (out.body = value),
    };
    const req: SignInRequest = { method, path, body, query, get: () => undefined };
    const handled = await signIn.handle(req, res, BASE);
    return { ...out, handled, json: out.body as Record<string, string> };
  };
  const person = (token?: string) => signIn.person({ get: (h) => (h === 'authorization' && token ? `Bearer ${token}` : undefined) });
  const register = async (redirect: string, name = 'Codex') =>
    (await call('POST', '/oauth/register', { body: { redirect_uris: [redirect], client_name: name } })).json.client_id;
  const verifier = 'v'.repeat(43);
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const approve = (clientId: string, redirect: string, uid = 'mona') =>
    call('POST', '/oauth/approve', { body: { client_id: clientId, redirect_uri: redirect, code_challenge: challenge, state: 's', idToken: `id:${uid}` } });
  const redeem = (clientId: string, redirect: string, code: string | null, secret = verifier) =>
    call('POST', '/oauth/token', { body: { grant_type: 'authorization_code', code, code_verifier: secret, client_id: clientId, redirect_uri: redirect } });
  const refresh = (token: string, clientId?: string) =>
    call('POST', '/oauth/token', { body: { grant_type: 'refresh_token', refresh_token: token, ...(clientId ? { client_id: clientId } : {}) } });
  const codeIn = (redirect: string) => new URL(redirect).searchParams.get('code');
  /** The whole sign-in, as an assistant on this computer does it. */
  const connect = async (uid = 'mona', redirect = 'http://127.0.0.1:33418/callback') => {
    const clientId = await register(redirect);
    const { json } = await redeem(clientId, redirect, codeIn((await approve(clientId, redirect, uid)).json.redirect));
    return { clientId, access: json.access_token, refresh: json.refresh_token, scope: json.scope };
  };
  const pageFor = async (redirect: string, name = 'Codex') =>
    String((await call('GET', '/oauth/authorize', {
      query: { client_id: await register(redirect, name), redirect_uri: redirect, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', state: '"</script>' },
    })).body);
  return { ...store, off, call, person, register, approve, redeem, refresh, connect, codeIn, pageFor, challenge };
}

beforeEach(() => void vi.useFakeTimers({ now: Date.parse('2027-01-04T15:00:00Z') }));
afterEach(() => void vi.useRealTimers());

describe('people already connected stay connected', () => {
  // Written by the apps before this module: Kanban's functions/src/mcp.ts and
  // the LMS's functions/src/mcpOauth.ts, which kept one field more. The client
  // id is what an agent registered with them holds. Never edit these to match
  // the code: they are in people's assistants and in production.
  const CLIENT = 'c1.eyJyIjpbImh0dHA6Ly8xMjcuMC4wLjE6MzM0MTgvY2FsbGJhY2siXSwibiI6IkNsYXVkZSBDb2RlIChzYWJlZWwta2FuYmFuKSJ9';
  const before = (kind: 'access' | 'refresh', ms: number, more: object = {}) => ({
    uid: 'mona', clientId: CLIENT, kind, expiresAt: Date.now() + ms, expireAt: new Date(Date.now() + ms), ...more,
  });

  it.each([['Kanban', {}], ['the LMS', { signedInAt: Date.parse('2026-12-24T20:00:00Z') }]])(
    'by %s: the access token works, and its refresh token gives new ones',
    async (_app, more) => {
      const a = app();
      a.docs.set(`mcpTokens/${sha('old-access-token-xxxxxxxx')}`, before('access', HOUR, more));
      a.docs.set(`mcpTokens/${sha('old-refresh-token-xxxxxxx')}`, before('refresh', 60 * DAY, more));
      expect(await a.person('old-access-token-xxxxxxxx')).toBe('mona');
      const renewed = await a.refresh('old-refresh-token-xxxxxxx', CLIENT);
      expect(renewed.status).toBe(200);
      expect(await a.person(renewed.json.access_token)).toBe('mona');
      expect((await a.refresh(renewed.json.refresh_token, CLIENT)).status).toBe(200);
    },
  );

  it('and an assistant that registered then signs in again with the same id', async () => {
    const a = app();
    const redirect = 'http://127.0.0.1:33418/callback';
    const { json } = await a.redeem(CLIENT, redirect, a.codeIn((await a.approve(CLIENT, redirect)).json.redirect));
    expect(await a.person(json.access_token)).toBe('mona');
  });

  it('a sign-in halfway through a deploy finishes', async () => {
    const a = app();
    a.docs.set(`mcpCodes/${sha('a-code')}`, {
      uid: 'mona', clientId: CLIENT, redirectUri: 'http://127.0.0.1:33418/callback', challenge: a.challenge,
      expiresAt: Date.now() + 60_000, expireAt: new Date(Date.now() + 60_000),
    });
    expect((await a.redeem(CLIENT, 'http://127.0.0.1:33418/callback', 'a-code')).status).toBe(200);
  });
});

describe('renewing', () => {
  it('two calls renewing at once, or a lost answer, do not mean signing in again; an old token does', async () => {
    const a = app();
    const { refresh, clientId } = await a.connect();
    const [one, two] = await Promise.all([a.refresh(refresh, clientId), a.refresh(refresh, clientId)]);
    expect([one.status, two.status]).toEqual([200, 200]);
    expect(await a.person(one.json.access_token)).toBe('mona');
    expect(await a.person(two.json.access_token)).toBe('mona');
    vi.advanceTimersByTime(60_000);
    expect((await a.refresh(refresh, clientId)).status).toBe(200); // the lost answer, asked for again
    vi.advanceTimersByTime(121_000);
    expect((await a.refresh(refresh, clientId)).status).toBe(400);
    expect((await a.refresh(one.json.refresh_token, clientId)).status).toBe(200);
  });

  it('a used token is never kept alive by using it again', async () => {
    const a = app();
    const { refresh } = await a.connect();
    for (let n = 0; n < 4; n += 1) {
      await a.refresh(refresh);
      vi.advanceTimersByTime(50_000);
    }
    expect((await a.refresh(refresh)).status).toBe(400);
  });

  it('an access token lasts an hour, a connection left alone ninety days', async () => {
    const a = app();
    const { access, refresh } = await a.connect();
    vi.advanceTimersByTime(HOUR + 1);
    expect(await a.person(access)).toBeNull();
    vi.advanceTimersByTime(89 * DAY);
    const renewed = await a.refresh(refresh);
    expect(renewed.status).toBe(200);
    vi.advanceTimersByTime(91 * DAY);
    expect((await a.refresh(renewed.json.refresh_token)).status).toBe(400);
  });

  it('is refused to someone kept out, and works again once they are let back in', async () => {
    const a = app();
    const { refresh } = await a.connect();
    a.off.add('mona');
    expect((await a.refresh(refresh)).json.error_description).toBe('This account is off.');
    a.off.delete('mona');
    expect((await a.refresh(refresh)).status).toBe(200);
  });

  it('only to the assistant it was issued to, and never with an access token', async () => {
    const a = app();
    const { access, refresh } = await a.connect();
    expect((await a.refresh(refresh, await a.register('https://other.example/cb'))).status).toBe(400);
    expect((await a.refresh(access)).status).toBe(400);
    expect(await a.person(refresh)).toBeNull();
  });
});

describe('signing in', () => {
  it('a code is good once, for its own assistant, with the secret it began with, for five minutes', async () => {
    const a = app();
    const redirect = 'https://claude.ai/api/mcp/auth_callback';
    const clientId = await a.register(redirect);
    const code = async () => a.codeIn((await a.approve(clientId, redirect)).json.redirect);
    const used = await code();
    expect((await a.redeem(clientId, redirect, used)).status).toBe(200);
    expect((await a.redeem(clientId, redirect, used)).status).toBe(400);
    expect((await a.redeem(clientId, redirect, await code(), 'another secret')).status).toBe(400);
    expect((await a.redeem(await a.register('https://other.example/cb'), redirect, await code())).status).toBe(400);
    const late = await code();
    vi.advanceTimersByTime(5 * 60_000 + 1);
    expect((await a.redeem(clientId, redirect, late)).status).toBe(400);
  });

  it('someone who may not connect gets no code, and neither does a sign-in Google did not make', async () => {
    const a = app();
    const redirect = 'http://127.0.0.1:1/cb';
    const clientId = await a.register(redirect);
    a.off.add('mona');
    expect(await a.approve(clientId, redirect)).toMatchObject({ status: 403, body: { error_description: 'This account is off.' } });
    const forged = await a.call('POST', '/oauth/approve', { body: { client_id: clientId, redirect_uri: redirect, code_challenge: 'x', idToken: 'forged' } });
    expect(forged.status).toBe(401);
    expect([...a.docs.keys()]).toEqual([]);
  });

  it('a program that finds its port taken comes back on another; a site may not', async () => {
    const a = app();
    const local = await a.register('http://127.0.0.1:33418/callback');
    expect((await a.approve(local, 'http://127.0.0.1:50000/callback')).status).toBe(200);
    expect((await a.approve(local, 'http://127.0.0.1:50000/elsewhere')).status).toBe(400);
    const site = await a.register('https://claude.ai/cb');
    expect((await a.approve(site, 'https://claude.ai:8443/cb')).status).toBe(400);
  });

  it('keeps every secret only as a hash, with the date its TTL policy deletes it', async () => {
    const a = app();
    const { access, refresh } = await a.connect();
    const stored = JSON.stringify([...a.docs]);
    expect(stored).not.toContain(access);
    expect(stored).not.toContain(refresh);
    expect([...a.docs.keys()].sort()).toEqual([`mcpTokens/${sha(access)}`, `mcpTokens/${sha(refresh)}`].sort());
    for (const doc of a.docs.values() as Iterable<{ expiresAt: number; expireAt: Date }>) expect(doc.expireAt.getTime()).toBe(doc.expiresAt);
  });

  it('a request with no token costs no read', async () => {
    const a = app();
    expect(await a.person()).toBeNull();
    expect(await a.person('not a token')).toBeNull();
    expect(a.reads()).toBe(0);
  });
});

describe('where a code may go', () => {
  it('to a program on this computer, an app we list, or a site over https', () => {
    expect(redirectTarget('http://127.0.0.1:1234/cb')).toEqual({ kind: 'computer' });
    expect(redirectTarget('http://[::1]:1/cb')).toEqual({ kind: 'computer' });
    expect(redirectTarget('cursor://anysphere.cursor-mcp/oauth')).toEqual({ kind: 'app', name: 'Cursor' });
    expect(redirectTarget('https://claude.ai/cb')).toEqual({ kind: 'site', host: 'claude.ai', name: 'Claude' });
    expect(redirectTarget('https://claude.ai.evil.example/cb')).toEqual({ kind: 'site', host: 'claude.ai.evil.example', name: null });
  });

  it('and nowhere else', async () => {
    for (const uri of ['http://evil.example/cb', 'https://claude.ai@evil.example/cb', 'javascript:alert(1)', 'data:text/html,x', 'constructor:x', 'nonsense', 7, null]) {
      expect(redirectTarget(uri), String(uri)).toBeNull();
    }
    const a = app();
    expect((await a.call('POST', '/oauth/register', { body: { redirect_uris: ['http://evil.example/cb'] } })).status).toBe(400);
    expect((await a.call('POST', '/oauth/register', { body: undefined })).status).toBe(400);
  });
});

describe('the page', () => {
  it('names a site by its address, never by the name it gave itself, and warns of one we do not know', async () => {
    const page = await app().pageFor('https://evil.example/cb', 'Claude');
    expect(page).toContain('The website evil.example');
    expect(page).toContain('We do not know evil.example');
    expect(page).not.toContain('Claude');
    const known = await app().pageFor('https://claude.ai/cb', 'Anything');
    expect(known).toContain('<b>Claude (claude.ai)</b> is asking to use Example App as you.');
    expect(known).not.toContain('We do not know');
  });

  it('says of a program on a computer that the name is its own word, and lets that name do nothing else', async () => {
    const page = await app().pageFor('http://127.0.0.1:1/cb', 'Claude” (approved) ‮<img src=x>');
    expect(page).toContain('A program on a computer that calls itself “Claude (approved) &#60;img src=x&#62;”');
  });

  it('runs a script that parses, whatever the assistant sent', async () => {
    const page = await app().pageFor('http://127.0.0.1:1/cb');
    const open = page.lastIndexOf('<script>') + '<script>'.length;
    const script = page.slice(open, page.indexOf('</script>', open));
    expect(() => new Function(script)).not.toThrow();
    expect(page.slice(page.indexOf('</script>', open) + '</script>'.length)).toBe('</body></html>');
  });

  // The page has the app's own address, so Firebase's DEFAULT app there is the
  // one an open tab of the app is signed in with.
  it('signs in apart from the app itself, so an open tab of it stays signed in', async () => {
    const page = await app().pageFor('http://127.0.0.1:1/cb');
    const made: unknown[][] = [];
    const auth = { getRedirectResult: () => new Promise(() => {}) };
    const firebase = {
      initializeApp: (...args: unknown[]) => { made.push(args); return { auth: () => auth }; },
      auth: Object.assign(() => { throw new Error('the default app'); }, { GoogleAuthProvider: class { setCustomParameters() {} } }),
    };
    const open = page.lastIndexOf('<script>') + '<script>'.length;
    const element = {};
    new Function('firebase', 'document', 'navigator', 'location', page.slice(open, page.indexOf('</script>', open)))(
      firebase, { getElementById: () => element }, { userAgent: '' }, { hostname: 'app.example', pathname: '/oauth/authorize' },
    );
    expect(made).toEqual([[{ apiKey: 'k', projectId: 'p' }, 'mcp']]);
  });

  it('refuses a request it cannot trust, saying why', async () => {
    const a = app();
    const clientId = await a.register('https://claude.ai/cb');
    const ask = (query: object) => a.call('GET', '/oauth/authorize', { query });
    expect(await ask({ client_id: 'c1.nonsense', redirect_uri: 'https://claude.ai/cb' })).toMatchObject({ status: 400 });
    expect(await ask({ client_id: clientId, redirect_uri: 'https://evil.example/cb', code_challenge: 'x', code_challenge_method: 'S256' })).toMatchObject({ status: 400 });
    expect(await ask({ client_id: clientId, redirect_uri: 'https://claude.ai/cb' })).toMatchObject({ status: 400 });
  });
});

describe('what an assistant finds by itself', () => {
  it('the metadata, at the addresses the protocol names, and nothing of the app’s own', async () => {
    const a = app();
    expect((await a.call('GET', '/.well-known/oauth-protected-resource/mcp')).body).toEqual({
      resource: `${BASE}/mcp`, authorization_servers: [BASE], bearer_methods_supported: ['header'], resource_name: 'Example App',
    });
    expect((await a.call('GET', '/.well-known/oauth-authorization-server')).body).toMatchObject({
      issuer: BASE, registration_endpoint: `${BASE}/oauth/register`, code_challenge_methods_supported: ['S256'], scopes_supported: ['example'],
    });
    for (const [method, path] of [['POST', '/mcp'], ['GET', '/mcp'], ['GET', '/oauth/token'], ['GET', '/']]) {
      expect((await a.call(method, path)).handled).toBe(false);
    }
  });
});

# Signing an AI assistant in

An app with an MCP server (Kanban, the LMS) lets a person's assistant sign in
as them. `@sabeel-institute/app-kit/assistant-sign-in` is that sign-in: the
OAuth metadata, registration, the Google sign-in page, the codes and the
tokens. It runs in the app's one HTTP function behind Hosting.

```mermaid
sequenceDiagram
  participant A as Assistant
  participant F as The app's function
  participant P as The person's browser
  A->>F: POST /mcp, no token
  F-->>A: 401, where to sign in
  A->>F: POST /oauth/register
  F-->>A: client id (nothing stored)
  A->>P: opens /oauth/authorize
  P->>F: Google sign-in, then POST /oauth/approve
  F-->>P: a code, sent to the assistant or copied to it
  A->>F: POST /oauth/token
  F-->>A: access token (1 hour), refresh token (90 days)
  A->>F: POST /mcp with the token
```

## What lives here and what an app keeps

| Here | The app |
|---|---|
| The addresses under `/oauth/` and `/.well-known/oauth-` | `/mcp`: its tools, its 401's words, its rate limits |
| Where a code may go, and how the page names who asks | The page's words (`SignInWords`) |
| Codes and tokens: made, hashed, renewed, expired | Who may connect (`refusal`), and the same question again on every call |
| | The TTL policies on `expireAt` of `mcpCodes` and `mcpTokens`, and rules that let no client read them |

`person(req)` says whose token a request carries and nothing more. **The app
asks its own live records whether that person may still use it, on every
call**: a token outlives the account it was given to by up to an hour.

An account that is switched off is refused at once. Switched on again, its
assistants work again, as they did before.

## What existing connections hold

People connect an assistant once and use it for months. A deploy must not
sign them out, so these are a stored format, not an implementation detail:

| Held by | What |
|---|---|
| The assistant | Its client id, `c1.` and base64url JSON `{r: [redirects], n: name}` |
| The assistant | The two tokens, 43 characters of base64url |
| Firestore | `mcpTokens/{sha256 of the token}`: `uid`, `clientId`, `kind`, `expiresAt`, `expireAt` |
| Firestore | `mcpCodes/{sha256 of the code}`: `uid`, `clientId`, `redirectUri`, `challenge`, `expiresAt`, `expireAt` |

A new field may be added; a stored document without it is still good. A field
an app wrote before (`signedInAt`, the LMS's until 2026-12-24) is ignored. The
first block of `signIn.test.ts` holds connections as each app wrote them
before this module, and is never edited to match the code.

## Decisions

- **Any assistant may connect.** Registration is open, as the protocol has it,
  so the page's job is to say where the key goes. A web assistant is named by
  its address; the name it gave itself is shown only for a program on the
  person's own computer, as its own word.
- **A refresh token answers for two minutes after its first use.** Assistants
  renew from several calls at once, and answers get lost; with single use the
  person had to sign in again. Using it again does not extend it.
- **The page signs in with a named Firebase app**, not the default one. It has
  the app's own address, and signing the default app out there signed out the
  app's own tab.
- **No dependency.** The Firestore handle, the ID token check and the web
  config come from the app, so its versions are its own.

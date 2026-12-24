/** The part of an HTTP request this reads; `onRequest`'s is one. */
export interface SignInRequest {
    method: string;
    path: string;
    body?: unknown;
    query: object;
    get(header: string): string | undefined;
}
/** The part of an HTTP response this writes; `onRequest`'s is one. */
export interface SignInResponse {
    status(code: number): SignInResponse;
    set(header: string, value: string): unknown;
    json(body: unknown): unknown;
    send(body: string): unknown;
}
interface Snapshot {
    exists: boolean;
    data(): object | undefined;
}
interface Ref {
    get(): Promise<Snapshot>;
    set(data: object): Promise<unknown>;
}
/** The part of the Admin SDK's Firestore this uses. */
export interface SignInDb {
    collection(name: string): {
        doc(id: string): Ref;
    };
    runTransaction<T>(run: (tx: {
        get(ref: Ref): Promise<Snapshot>;
        delete(ref: Ref): unknown;
    }) => Promise<T>): Promise<T>;
    batch(): {
        set(ref: Ref, data: object): unknown;
        update(ref: Ref, data: object): unknown;
        commit(): Promise<unknown>;
    };
}
/** The app's words on the sign-in page. Plain text; the page escapes it. */
export interface SignInWords {
    /** The page's heading: "Connect your assistant to the LMS". */
    heading: string;
    /** What the program is called throughout: "assistant" or "agent". */
    noun: string;
    /** After who is asking: "is asking to read … as you: …". */
    asks: string;
    /** What the person should weigh, each a line of its own. */
    notes: readonly string[];
    /** What anyone who takes the key could do: "read every student’s record as you". */
    power: string;
}
export interface AssistantSignInOptions {
    /** The app's name in the metadata an assistant reads: "Sabeel Kanban". */
    name: string;
    /** The one scope its tokens carry. */
    scope: string;
    words: SignInWords;
    /** The app's Firebase web config, for the page's Google sign-in. */
    firebase: object;
    /** The Google Workspace domain the account chooser offers. A hint: the app's own gate decides. */
    emailDomain: string;
    /** The Auth emulator's port, in tests and development. */
    authEmulatorPort?: string;
    /** Read at each request, so nothing connects while the module loads. */
    db(): SignInDb;
    /** The uid behind a Google sign-in's ID token; throws when it is not one. */
    verify(idToken: string): Promise<string>;
    /** Why this person may not connect an assistant now, or null. Asked at the sign-in and at every renewal. */
    refusal(uid: string): Promise<string | null>;
}
export interface AssistantSignIn {
    /** Answer the request if it is part of a sign-in (`/.well-known/oauth-*`, `/oauth/*`); false when it is not. */
    handle(req: SignInRequest, res: SignInResponse, base: string): Promise<boolean>;
    /**
     * Whose assistant sent this request, or null. Without a token nothing is
     * read. The app asks its own live records whether they may still use it.
     */
    person(req: Pick<SignInRequest, 'get'>): Promise<string | null>;
    /** The `WWW-Authenticate` header of the 401 that starts a sign-in. */
    challenge(base: string): string;
}
/** Where a code would be sent, as the sign-in page tells it. */
export type Target = 
/** A program waiting on the person's own machine: known only by what it calls itself. */
{
    kind: 'computer';
}
/** An app on this device, by its own address scheme. */
 | {
    kind: 'app';
    name: string;
}
/** A website: `name` when it is an assistant we know. */
 | {
    kind: 'site';
    host: string;
    name: string | null;
};
/** Where a code to this address would go; null when it is no place for one: not encrypted, or not an address. */
export declare function redirectTarget(uri: unknown): Target | null;
export declare function assistantSignIn(options: AssistantSignInOptions): AssistantSignIn;
export {};

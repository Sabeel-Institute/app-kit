/**
 * The sign-in page: one HTML document outside any app and its theme, so the
 * brand's colours are written out (the `sabeel-brand` skill has them).
 */
import type { SignInWords } from '.';
/** The document. `body` and `script` are HTML made here; `refused` is a sentence to show instead. */
export declare function page(title: string, content: {
    body: string;
    script: string;
} | {
    refused: string;
}): string;
export declare const signInPanel: (who: string, warning: string | null, words: SignInWords) => string;
export declare const donePanel: ({ noun, power }: SignInWords) => string;
export declare function signInScript(o: {
    params: object;
    firebase: object;
    emailDomain: string;
    authEmulatorPort?: string;
    noun: string;
}): string;

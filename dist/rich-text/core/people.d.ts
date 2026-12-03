/**
 * Narrowing a list of people by what was typed: ONE matcher for every place
 * the app picks a person — adding someone to a board, assigning a card,
 * Search's "Assigned to" filter and the @mention list.
 *
 * Each of those used to match its own way. The mention list had learnt not to
 * match the shared email domain (every address ends `@oursabeel.com`, so typing
 * "o" or "s" matched everybody) and to put a match at the start of a name
 * first; the others still matched the whole address, and adding someone could
 * not be narrowed at all. Typing the same letters now finds the same people in
 * the same order everywhere.
 */
/**
 * The handle shown in text. Derived from the email local part rather than the
 * display name, because names collide and contain spaces, and because everyone
 * already knows their own address.
 */
export declare function handleFor(email: string): string;
/** Anything with a name; an address, when the picker has one. */
export interface PersonLike {
    displayName: string;
    /**
     * Matched by its HANDLE only, never the domain. Absent where a picker holds
     * names alone (the add-someone list is sent no addresses).
     */
    email?: string;
}
/**
 * The people who match `query`, best first, ties by name. An empty query keeps
 * everyone, by name. `first` floats some people above the rest (the mention
 * list puts those already on the card there); it only REORDERS — nobody who
 * does not match comes back for being in it.
 */
export declare function matchPeople<T extends PersonLike>(query: string, people: readonly T[], opts?: {
    first?: (person: T) => boolean;
}): T[];
/** The words every person picker uses, so the four read as one control. */
export declare const PEOPLE_FILTER_LABEL = "Filter people";
export declare const NO_PEOPLE_MATCH = "No one matches.";

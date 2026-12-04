/**
 * An agent's markdown, as the app's editors would have stored it.
 *
 * `stored` is the text the agent is editing: the notes or the description as
 * read, or the comment being edited. A line the agent hands back exactly as it
 * stands there is a person's, already in the app's form, and passes through
 * untouched: the app does not escape `#`, `>`, backticks, `~~` or `_`, so a
 * colleague's "# of guests: 40" or "Door code `4471`" would otherwise be
 * rewritten the moment an agent saved the page around it. Only lines the
 * agent wrote are converted.
 */
export declare function fromAgentMarkdown(markdown: string, stored?: string): string;

/** What tapping a link in rich text does: set by `RichTextProvider`. */
let opener: (href: string) => void = () => undefined;

export function setOpenLink(fn: (href: string) => void): void {
  opener = fn;
}

export function openRichHref(href: string): void {
  opener(href);
}

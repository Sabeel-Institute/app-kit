import { useRichKit, type RichTheme } from './kit';

/** The colours, from the app. */
export function useTheme(): RichTheme {
  return useRichKit().theme;
}

/** Spacing, in points: the 4-point grid both apps use. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 14, pill: 999 } as const;

export const type = {
  body: { fontSize: 15, fontWeight: '400' },
  label: { fontSize: 13, fontWeight: '500' },
  caption: { fontSize: 12, fontWeight: '400' },
} as const;

/**
 * The gap between paragraphs and lists: one blank line of body text, as a
 * phone draws the blank line it puts between blocks. The browser had 8
 * points, so a paragraph break looked like no break at all.
 */
export const blockGap = Math.round(type.body.fontSize * 1.2);

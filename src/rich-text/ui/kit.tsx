import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { Linking } from 'react-native';
import { setOpenLink } from './openLink';

/**
 * What the rich-text components take from the app that uses them, once, at
 * its root. Everything else they need is their own.
 */

/** The colours the components draw with: the app's theme, or a mapping of it. */
export interface RichTheme {
  text: { primary: string; secondary: string; muted: string; danger: string };
  accent: { base: string; hover: string; onAccent: string };
  bg: { surface: string; inset: string; accentSoft: string };
  border: { subtle: string };
  feedback: { danger: string };
}

/** The glyphs the components draw. The app's icon font must hold them. */
export const RICH_ICONS = [
  'format-bold',
  'format-italic',
  'format-list-bulleted',
  'format-list-numbered',
  'link',
] as const;
export type RichIconName = (typeof RICH_ICONS)[number];

export interface RichSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export interface RichKit {
  theme: RichTheme;
  /** The app's sheet, so the link panel looks and moves like its others. */
  Sheet: ComponentType<RichSheetProps>;
  Icon: ComponentType<{ name: RichIconName; size: number; color: string }>;
  /** What tapping a link does; the system's opener when not given. */
  openLink?: (href: string) => void;
}

const KitContext = createContext<RichKit | null>(null);

export function RichTextProvider({ kit, children }: { kit: RichKit; children: ReactNode }) {
  setOpenLink(kit.openLink ?? ((href) => void Linking.openURL(href).catch(() => undefined)));
  return <KitContext.Provider value={kit}>{children}</KitContext.Provider>;
}

export function useRichKit(): RichKit {
  const kit = useContext(KitContext);
  if (!kit) throw new Error('Rich text needs a RichTextProvider at the root of the app');
  return kit;
}

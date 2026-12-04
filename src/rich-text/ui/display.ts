// What draws rich text and what the app supplies, without the editor: an app
// that loads the editor on demand imports this and `./editor` lazily.
export { RichTextProvider, RICH_ICONS, type RichKit, type RichTheme, type RichIconName, type RichSheetProps } from './kit';
export { RichText } from './components/RichText';
export { OverlayLayer } from './components/MentionOverlay';

/**
 * A parsed description or comment, on a phone: ONE native text view.
 *
 * Android selection cannot cross text views. Drawn as one `Text` per paragraph
 * and list row, "Select all" took one paragraph, and a list row without
 * `selectable` could not be selected at all. So the whole document has to be a
 * single view, and only a real list span keeps a wrapped bullet line indented:
 * a single React Native `Text` puts it back at the left edge. The editor's
 * library already ships such a view, so this adds no library.
 *
 * The browser keeps `RichDocView.web.tsx`, whose selection already crosses
 * elements. Both take the document `RichText` parsed.
 *
 * A long-press that starts on a link opens the link, as it does in a plain
 * `Text`. Selecting across one still works by dragging a handle over it.
 */
import { useMemo } from 'react';
import { EnrichedText } from 'react-native-enriched-html';
import { richDocToDisplayHtml, type RichDoc } from '../../core';
import { type, useTheme } from '../theme';
import { useRichHtmlStyle } from './richHtmlStyle';
import { openRichHref } from '../openLink';

// Both phones hand the address back decoded, as it was stored.
function openLink({ url }: { url: string }) {
  openRichHref(url);
}

export function RichDocView({ doc }: { doc: RichDoc }) {
  const t = useTheme();
  const style = useMemo(() => ({ ...type.body, color: t.text.primary }), [t]);
  const shared = useRichHtmlStyle();
  // Memoised because a new object re-parses the text natively (see
  // `useRichHtmlStyle`). pressColor too, or a pressed link flashes the
  // library's own dark blue.
  const htmlStyle = useMemo(
    () => ({ ...shared, a: { ...shared.a, pressColor: t.accent.hover } }),
    [shared, t],
  );
  return (
    <EnrichedText
      selectable
      useHtmlNormalizer={false}
      style={style}
      htmlStyle={htmlStyle}
      onLinkPress={openLink}
    >
      {richDocToDisplayHtml(doc)}
    </EnrichedText>
  );
}

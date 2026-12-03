import { useRichKit, type RichSheetProps } from '../kit';

/** The app's own sheet (`RichKit.Sheet`). */
export function Sheet(props: RichSheetProps) {
  const { Sheet: AppSheet } = useRichKit();
  return <AppSheet {...props} />;
}

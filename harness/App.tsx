import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  OverlayLayer,
  RichEditor,
  RichText,
  RichTextProvider,
  type RichKit,
  type RichSheetProps,
} from '../src/rich-text/ui';
import { FIXTURES, PEOPLE } from './fixtures';

/**
 * One screen of app-kit's rich text, for the browser and phone checks
 * (`scripts/web-e2e.mjs`, `maestro/`): the editor, Save, Reopen, what was
 * saved as stored text, and the display drawing it. Load buttons open the
 * editor on a fixture. Nothing here is an app's: a stand-in sheet, letters for
 * icons, plain colours. A browser keeps what was saved across a reload, so a
 * check can reopen the editor from storage; a phone reopens with Reopen.
 */

const THEME: RichKit['theme'] = {
  text: { primary: '#1F1A17', secondary: '#4A403A', muted: '#6B5F57', danger: '#A3122E' },
  accent: { base: '#83114F', hover: '#6A0D40', onAccent: '#FFFFFF' },
  bg: { surface: '#FFFFFF', inset: '#F2E8DC', accentSoft: '#F3DDE8' },
  border: { subtle: '#CBBFB3' },
  feedback: { danger: '#A3122E' },
};

const GLYPHS: Record<string, string> = {
  'format-bold': 'B',
  'format-italic': 'I',
  'format-list-bulleted': '•',
  'format-list-numbered': '1.',
  link: '⛓',
};

function Sheet({ visible, title, onClose, children }: RichSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <Text style={s.title}>{title}</Text>
          {children}
          <Button label="Cancel" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const KIT: RichKit = {
  theme: THEME,
  Sheet,
  Icon: ({ name, size, color }) => <Text style={{ fontSize: size * 0.75, color, fontWeight: '700' }}>{GLYPHS[name]}</Text>,
  openLink: () => undefined,
};

const KEY = 'app-kit-harness.saved';
const storage = Platform.OS === 'web' ? globalThis.localStorage : undefined;

export default function App() {
  const [opened, setOpened] = useState(() => storage?.getItem(KEY) ?? '');
  const [saved, setSaved] = useState(() => storage?.getItem(KEY) ?? '');
  const [draft, setDraft] = useState(opened);
  // Whether the editor ever reported something other than what it opened
  // on: proof that typing reached it, so "Saved as opened" after typing and
  // erasing is a round trip and not the fixture saved untouched.
  const [edited, setEdited] = useState(false);
  const [generation, setGeneration] = useState(0);

  const [diag, setDiag] = useState('');
  useEffect(() => {
    const t = setInterval(() => setDiag(String((globalThis as Record<string, unknown>).__diag ?? '')), 300);
    return () => clearInterval(t);
  }, []);
  const open = (markdown: string) => {
    setOpened(markdown);
    setDraft(markdown);
    setEdited(false);
    setGeneration((g) => g + 1);
  };
  const change = (markdown: string) => {
    setDraft(markdown);
    if (markdown !== opened) setEdited(true);
  };
  const save = () => {
    setSaved(draft);
    storage?.setItem(KEY, draft);
  };

  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <RichTextProvider kit={KIT}>
          <SafeAreaView style={s.screen}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
              <Text testID="diag" style={{ fontSize: 9 }}>{`DRAFT ${JSON.stringify(draft)}\nLINK ${diag}`}</Text>
              <View style={s.row}>
                {Object.entries(FIXTURES).map(([name, markdown]) => (
                  <Button key={name} label={`Load ${name}`} testID={`load-${name}`} onPress={() => open(markdown)} />
                ))}
              </View>
              <RichEditor
                key={generation}
                initialMarkdown={opened}
                onChangeMarkdown={change}
                candidates={PEOPLE}
                label="Text"
                testID="editor"
                minHeight={96}
              />
              <View style={s.row}>
                <Button label="Save" testID="save" onPress={save} />
                <Button label="Reopen" testID="reopen" onPress={() => open(saved)} />
              </View>
              <Section title="Saved">
                <Text testID="saved" selectable style={s.mono}>
                  {saved}
                </Text>
                <Text testID="saved-state" style={s.note}>
                  {saved === opened ? 'Saved as opened' : 'Saved with changes'}
                </Text>
                <Text testID="edited" style={s.note}>
                  {edited ? 'Edited since opened' : 'Not edited since opened'}
                </Text>
              </Section>
              <Section title="Display">
                <View testID="display">
                  <RichText markdown={saved} />
                </View>
              </Section>
            </ScrollView>
            <OverlayLayer />
          </SafeAreaView>
        </RichTextProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

function Button({ label, testID, onPress }: { label: string; testID?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" testID={testID} onPress={onPress} style={s.button}>
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6EBDD' },
  content: { padding: 12, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: { backgroundColor: '#83114F', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8 },
  buttonText: { color: '#FFFFFF', fontSize: 13 },
  section: { gap: 4 },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: '#4A403A' },
  mono: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12, color: '#1F1A17' },
  note: { fontSize: 12, color: '#4A403A' },
  backdrop: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)', padding: 16 },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, gap: 8 },
  title: { fontSize: 17, fontWeight: '600', color: '#1F1A17' },
});

import { forwardRef, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useRichKit, type RichIconName } from '../kit';
import { radius, space, type, useTheme } from '../theme';

/*
 * The few controls the rich-text components draw, as both apps draw them
 * (Kanban's `components/ui.tsx`, whose comments give the reasons).
 */

/** One ink size for every icon button; the 44x44 box spaces them. */
const ICON_INK = 24;

export function IconAction({
  icon,
  label,
  onPress,
  disabled,
  selected,
  testID,
}: {
  testID?: string;
  icon: RichIconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** A toggle that is on, announced and drawn as such. */
  selected?: boolean;
}) {
  const t = useTheme();
  const { Icon } = useRichKit();
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected }}
      // react-native-web maps no ARIA from `accessibilityState.selected`.
      aria-pressed={selected}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.action,
        selected && { backgroundColor: t.bg.accentSoft, borderRadius: radius.sm },
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Icon name={icon} size={ICON_INK} color={t.text.secondary} />
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  busy,
  testID,
}: {
  label: string;
  testID?: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  busy?: boolean;
}) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.accent.base : t.bg.inset;
  const fg = variant === 'secondary' ? t.text.primary : t.accent.onAccent;
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[type.label, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[type.caption, { color: t.text.secondary }]}>{children}</Text>;
}

export function Body({ children, numberOfLines }: { children: ReactNode; numberOfLines?: number }) {
  const t = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[type.body, { color: t.text.secondary }]}>
      {children}
    </Text>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export const TextField = forwardRef<
  TextInput,
  {
    value: string;
    onChangeText: (v: string) => void;
    placeholder?: string;
    onSubmit?: () => void;
    autoFocus?: boolean;
    label?: string;
    onFocus?: TextInputProps['onFocus'];
    onBlur?: TextInputProps['onBlur'];
    kind?: 'url';
    testID?: string;
  }
>(function TextField({ value, onChangeText, placeholder, onSubmit, autoFocus, label, onFocus, onBlur, kind, testID }, ref) {
  const t = useTheme();
  return (
    <TextInput
      ref={ref}
      testID={testID}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={t.text.muted}
      onSubmitEditing={onSubmit}
      autoFocus={autoFocus}
      onFocus={onFocus}
      onBlur={onBlur}
      accessibilityLabel={label ?? placeholder}
      {...(kind === 'url' ? { autoCapitalize: 'none' as const, autoCorrect: false, keyboardType: 'url' as const } : null)}
      style={[styles.input, { backgroundColor: t.bg.inset, color: t.text.primary, borderColor: t.border.subtle }]}
    />
  );
});

const styles = StyleSheet.create({
  action: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  button: {
    borderRadius: radius.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    padding: space.md,
    minHeight: 44,
    ...type.body,
  },
});

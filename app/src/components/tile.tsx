import { Pressable, StyleSheet, Text, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';

import { Palette, Surface, Type } from '@/constants/theme';

// Only browsers have a mouse, so React Native's types leave `hovered` out.
type PressState = PressableStateCallbackType & { hovered?: boolean };

type TileProps = {
  label: string;
  onPress: () => void;
  kind?: 'plain' | 'picked' | 'main';
  disabled?: boolean;
  /** Set for buttons that switch on and off. */
  checked?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Tile({
  label,
  onPress,
  kind = 'plain',
  disabled = false,
  checked,
  accessibilityLabel,
  style,
}: TileProps) {
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
      aria-checked={checked}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered }: PressState) => [
        styles.tile,
        kind === 'picked' && styles.picked,
        kind === 'main' && styles.main,
        hovered && !disabled && styles.hovered,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}>
      <Text numberOfLines={2} style={[styles.label, kind === 'main' && styles.mainLabel]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    ...Surface,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  picked: { borderColor: Palette.indigo, backgroundColor: Palette.picked },
  main: { borderColor: Palette.indigo, backgroundColor: Palette.indigo },
  hovered: { borderColor: Palette.indigo },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
  label: {
    textAlign: 'center',
    fontFamily: Type.label,
    fontSize: 16,
    lineHeight: 20,
    color: Palette.ink,
  },
  mainLabel: { fontSize: 19, lineHeight: 24, color: Palette.onIndigo },
});

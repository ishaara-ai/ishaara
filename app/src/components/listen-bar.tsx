import { Pressable, StyleSheet, Text } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { Waveform } from '@/components/waveform';
import { Palette, Spacing, Surface, Type } from '@/constants/theme';

type ListenBarProps = {
  listening: boolean;
  speaking: boolean;
  bars: SharedValue<number[]>;
  onToggle: () => void;
};

/** Always shows whether the mic is on. */
export function ListenBar({ listening, speaking, bars, onToggle }: ListenBarProps) {
  const label = speaking
    ? 'Mic is off while speaking'
    : listening
      ? 'Listening. Tap to stop'
      : 'Tap to listen';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={speaking}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.bar,
        listening && styles.listening,
        pressed && styles.pressed,
      ]}>
      {listening && <Waveform bars={bars} side="left" height={28} />}
      <Text style={[styles.label, listening && styles.listeningLabel]}>{label}</Text>
      {listening && <Waveform bars={bars} side="right" height={28} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    ...Surface,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  listening: { borderColor: Palette.recording },
  pressed: { opacity: 0.75 },
  label: { fontFamily: Type.label, fontSize: 16, lineHeight: 22, color: Palette.ink },
  listeningLabel: { color: Palette.recording },
});

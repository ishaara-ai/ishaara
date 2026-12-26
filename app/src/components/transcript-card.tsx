import { Linking, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Palette, Spacing, Type } from '@/constants/theme';
import type { ListenState } from '@/hooks/use-listen';

type TranscriptCardProps = {
  state: Extract<ListenState, { status: 'heard' | 'failed' }>;
};

/** Shows what was said, or what went wrong. */
export function TranscriptCard({ state }: TranscriptCardProps) {
  const heard = state.status === 'heard';
  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      accessibilityLiveRegion="polite"
      style={styles.card}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>{heard ? 'They said' : 'That didn’t work'}</Text>
        <Text style={heard ? styles.speech : styles.message}>
          {heard ? state.text : state.message}
        </Text>
        {!heard && state.needsSettings && (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openSettings()}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
            <Text style={styles.buttonText}>Open settings</Text>
          </Pressable>
        )}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexShrink: 1,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: Palette.cardEdge,
    backgroundColor: Palette.card,
    boxShadow: '0 12px 32px rgba(16, 19, 31, 0.18)',
    overflow: 'hidden',
  },
  content: { padding: Spacing.four, gap: Spacing.two },
  label: { fontFamily: Type.label, fontSize: 15, lineHeight: 20, color: Palette.inkSoft },
  // Tall lines, so vowel marks above and below Indian letters aren't cut off.
  speech: { fontFamily: Type.speech, fontSize: 24, lineHeight: 38, color: Palette.ink },
  message: { fontFamily: Type.heading, fontSize: 18, lineHeight: 26, color: Palette.ink },
  button: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 48,
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.four,
    borderRadius: 24,
    backgroundColor: Palette.indigo,
  },
  pressed: { opacity: 0.85 },
  buttonText: { fontFamily: Type.label, fontSize: 16, color: Palette.onIndigo },
});

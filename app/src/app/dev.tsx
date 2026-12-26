import { useAudioPlayer } from 'expo-audio';
import type { File } from 'expo-file-system';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { fetchSpeech, type Model } from '@/lib/api';

const LINE = 'हाँ बेटा, खा लिया!';

/** Temporary: compares the Pro and Flash voices until the reply cards replace it in Phase 2. */
export default function VoiceTestScreen() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const clip = useRef<File | null>(null);
  const player = useAudioPlayer();

  async function speak(name: string, model: Model) {
    const started = Date.now();
    setBusy(true);
    try {
      const next = await fetchSpeech(LINE, model);
      player.replace({ uri: next.uri });
      player.play();
      clip.current?.delete();
      clip.current = next;
      setNote(`${name}: ${((Date.now() - started) / 1000).toFixed(2)} s`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.content}>
        <ThemedText type="subtitle">{LINE}</ThemedText>
        <Button label="Speak with Pro" disabled={busy} onPress={() => speak('Pro', 'pro')} />
        <Button label="Speak with Flash" disabled={busy} onPress={() => speak('Flash', 'flash')} />
        <ThemedText themeColor="textSecondary">{busy ? 'Please wait…' : note}</ThemedText>
      </SafeAreaView>
    </ThemedView>
  );
}

type ButtonProps = { label: string; disabled: boolean; onPress: () => void };

function Button({ label, disabled, onPress }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => (pressed || disabled) && styles.dimmed}>
      <ThemedView type="backgroundElement" style={styles.button}>
        <ThemedText>{label}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
  button: { alignItems: 'center', padding: Spacing.four, borderRadius: Spacing.three },
  dimmed: { opacity: 0.5 },
});

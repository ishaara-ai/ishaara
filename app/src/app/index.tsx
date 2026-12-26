import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  type RecordingOptions,
  type RecordingStatus,
} from 'expo-audio';
import type { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { fetchSpeech, transcribe, type Model } from '@/lib/api';

const LINE = 'हाँ बेटा, खा लिया!';

// Saaras takes 30 seconds at most.
const MAX_SECONDS = 28;

// Speech doesn't need stereo, and a smaller file uploads faster.
const SPEECH: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64000,
};

type Status = 'idle' | 'loading' | 'recording' | 'thinking';

export default function PhaseOneScreen() {
  const [status, setStatus] = useState<Status>('idle');
  const [heard, setHeard] = useState('');
  const [note, setNote] = useState('');
  const clip = useRef<File | null>(null);
  const player = useAudioPlayer();
  const recorder = useAudioRecorder(SPEECH, onRecordingStatus);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
  }, []);

  /** Runs one request, showing how long it took or what went wrong. */
  async function timed(name: string, work: () => Promise<void>) {
    const started = Date.now();
    setNote('');
    try {
      await work();
      setNote(`${name}: ${((Date.now() - started) / 1000).toFixed(2)} s`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setStatus('idle');
    }
  }

  function speak(model: Model) {
    setStatus('loading');
    return timed(model === 'pro' ? 'Pro' : 'Flash', async () => {
      const next = await fetchSpeech(LINE, model);
      player.replace({ uri: next.uri });
      player.play();
      clip.current?.delete();
      clip.current = next;
    });
  }

  async function startRecording() {
    setNote('');
    setHeard('');
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setNote('Ishaara needs the mic to listen. Allow it in Settings.');
        return;
      }
      player.pause();
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_SECONDS });
      setStatus('recording');
    } catch {
      setNote("Couldn't start the mic. Please try again.");
    }
  }

  // Fires for a tap on Stop and for the time limit.
  function onRecordingStatus({ isFinished, hasError, url }: RecordingStatus) {
    if (hasError || (isFinished && !url)) {
      setNote("Recording didn't work. Please try again.");
      setStatus('idle');
    } else if (isFinished && url) {
      setStatus('thinking');
      timed('Heard in', async () => setHeard(await transcribe(url)));
    }
  }

  async function stopRecording() {
    try {
      await recorder.stop();
    } catch {
      setNote("Recording didn't work. Please try again.");
      setStatus('idle');
    }
  }

  const recording = status === 'recording';
  const busy = status === 'loading' || status === 'thinking';

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.content}>
        <ThemedText type="subtitle">{LINE}</ThemedText>
        <Button label="Speak with Pro" disabled={busy || recording} onPress={() => speak('pro')} />
        <Button
          label="Speak with Flash"
          disabled={busy || recording}
          onPress={() => speak('flash')}
        />
        <Button
          label={recording ? 'Listening. Tap to stop' : 'Record'}
          active={recording}
          disabled={busy}
          onPress={recording ? stopRecording : startRecording}
        />
        <ThemedText type="subtitle">{heard}</ThemedText>
        <ThemedText themeColor="textSecondary">{busy ? 'Please wait…' : note}</ThemedText>
      </SafeAreaView>
    </ThemedView>
  );
}

type ButtonProps = { label: string; active?: boolean; disabled: boolean; onPress: () => void };

function Button({ label, active, disabled, onPress }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => (pressed || disabled) && styles.dimmed}>
      <ThemedView type="backgroundElement" style={[styles.button, active && styles.active]}>
        <ThemedText style={active && styles.activeText}>{label}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', gap: Spacing.three, padding: Spacing.four },
  button: { alignItems: 'center', padding: Spacing.four, borderRadius: Spacing.three },
  active: { backgroundColor: '#C62828' },
  activeText: { color: '#ffffff' },
  dimmed: { opacity: 0.5 },
});

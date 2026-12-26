import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MicButton } from '@/components/mic-button';
import { TranscriptCard } from '@/components/transcript-card';
import { Waveform } from '@/components/waveform';
import { Palette, Spacing, Type } from '@/constants/theme';
import { MAX_SECONDS, useListen, type ListenState } from '@/hooks/use-listen';
import { useWaveform } from '@/hooks/use-waveform';

const TITLES: Record<ListenState['status'], string> = {
  idle: 'Ready to listen',
  recording: 'Listening',
  thinking: 'Writing it down',
  heard: 'Ready to listen',
  failed: 'Ready to listen',
};

export default function TalkScreen() {
  const { state, recorder, start, stop } = useListen();
  const { bars, seconds } = useWaveform(state.status, recorder);
  const { status } = state;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.content}>
        {/* The voice test screen is only reachable in development builds. */}
        <Text style={styles.name} onLongPress={__DEV__ ? () => router.push('/dev') : undefined}>
          Ishaara
        </Text>
        <Text style={styles.title} accessibilityLiveRegion="polite">
          {TITLES[status]}
        </Text>

        <View style={styles.mic}>
          <Waveform bars={bars} side="left" />
          <MicButton status={status} bars={bars} onStart={start} onStop={stop} />
          <Waveform bars={bars} side="right" />
        </View>
        <Text style={styles.caption}>{caption(status, seconds)}</Text>

        <View style={styles.bottom}>
          {state.status === 'heard' || state.status === 'failed' ? (
            <TranscriptCard state={state} />
          ) : (
            status === 'idle' && (
              <Text style={styles.hint}>Hindi or Hinglish, up to {MAX_SECONDS} seconds</Text>
            )
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function caption(status: ListenState['status'], seconds: number) {
  switch (status) {
    case 'idle':
      return 'Tap to listen';
    case 'recording':
      return `0:${String(seconds).padStart(2, '0')}  ·  Tap to stop`;
    case 'thinking':
      return 'Just a moment';
    default:
      return 'Tap to listen again';
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.indigo, backgroundImage: Palette.gradient },
  content: { flex: 1, paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  name: { fontFamily: Type.label, fontSize: 20, lineHeight: 28, color: Palette.indigo },
  title: {
    marginTop: Spacing.four,
    fontFamily: Type.heading,
    fontSize: 36,
    lineHeight: 44,
    color: Palette.ink,
  },
  mic: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.six },
  caption: {
    marginTop: Spacing.three,
    textAlign: 'center',
    fontFamily: Type.label,
    fontSize: 17,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    color: Palette.ink,
  },
  bottom: { flex: 1, justifyContent: 'flex-end', marginTop: Spacing.four },
  hint: {
    textAlign: 'center',
    fontFamily: Type.heading,
    fontSize: 15,
    lineHeight: 22,
    color: Palette.onIndigo,
  },
});

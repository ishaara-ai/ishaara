import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';

import { Palette } from '@/constants/theme';
import type { ListenState } from '@/hooks/use-listen';
import { FRAME_MS } from '@/hooks/use-waveform';

type MicButtonProps = {
  status: ListenState['status'];
  bars: SharedValue<number[]>;
  onStart: () => void;
  onStop: () => void;
};

export function MicButton({ status, bars, onStart, onStop }: MicButtonProps) {
  const recording = status === 'recording';
  const thinking = status === 'thinking';

  // The halo swells with the newest sound.
  const halo = useAnimatedStyle(() => ({
    transform: [
      { scale: withTiming(recording ? 1 + bars.get()[0] * 0.2 : 1, { duration: FRAME_MS * 2 }) },
    ],
  }));

  return (
    <View style={styles.frame}>
      <Animated.View style={[styles.halo, halo]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recording ? 'Stop listening' : 'Listen'}
        accessibilityState={{ busy: thinking }}
        disabled={thinking}
        onPress={recording ? onStop : onStart}
        style={({ pressed }) => [
          styles.button,
          recording && styles.recording,
          pressed && styles.pressed,
        ]}>
        {thinking ? (
          <ActivityIndicator color={Palette.onIndigo} />
        ) : (
          <SymbolView
            name={
              recording
                ? { ios: 'stop.fill', android: 'stop', web: 'stop' }
                : { ios: 'mic', android: 'mic', web: 'mic' }
            }
            tintColor={Palette.onIndigo}
            size={34}
          />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 124, height: 124, alignItems: 'center', justifyContent: 'center' },
  halo: {
    ...StyleSheet.absoluteFill,
    borderRadius: 62,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.6), 0 8px 28px rgba(38, 48, 155, 0.14)',
  },
  button: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.indigo,
    boxShadow: '0 6px 16px rgba(38, 48, 155, 0.35)',
  },
  recording: {
    backgroundColor: Palette.recording,
    boxShadow: '0 6px 16px rgba(213, 48, 62, 0.35)',
  },
  pressed: { transform: [{ scale: 0.95 }] },
});

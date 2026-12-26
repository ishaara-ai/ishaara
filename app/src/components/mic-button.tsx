import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';

import { Palette } from '@/constants/theme';
import { FRAME_MS } from '@/hooks/use-bars';

type MicButtonProps = {
  listening: boolean;
  disabled: boolean;
  bars: SharedValue<number[]>;
  onToggle: () => void;
};

export function MicButton({ listening, disabled, bars, onToggle }: MicButtonProps) {
  // The halo swells with the newest sound.
  const halo = useAnimatedStyle(() => ({
    transform: [
      { scale: withTiming(listening ? 1 + bars.get()[0] * 0.2 : 1, { duration: FRAME_MS * 1.5 }) },
    ],
  }));

  return (
    <View style={styles.frame}>
      <Animated.View style={[styles.halo, halo]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listening ? 'Stop listening' : 'Listen'}
        disabled={disabled}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.button,
          listening && styles.recording,
          pressed && styles.pressed,
        ]}>
        <SymbolView
          name={
            listening
              ? { ios: 'stop.fill', android: 'stop', web: 'stop' }
              : { ios: 'mic', android: 'mic', web: 'mic' }
          }
          tintColor={Palette.onIndigo}
          size={34}
        />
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

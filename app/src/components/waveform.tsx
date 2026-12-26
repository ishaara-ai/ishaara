import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';

import { Palette } from '@/constants/theme';
import { FRAME_MS } from '@/hooks/use-waveform';

const HEIGHT = 84;

type WaveformProps = {
  bars: SharedValue<number[]>;
  /** The side of the mic it sits on. New sound starts at the mic and moves outwards. */
  side: 'left' | 'right';
};

export function Waveform({ bars, side }: WaveformProps) {
  return (
    <View style={[styles.row, side === 'left' && styles.left]}>
      {bars.get().map((_, index, all) => (
        <Bar key={index} bars={bars} index={index} opacity={1 - (index / all.length) * 0.8} />
      ))}
    </View>
  );
}

function Bar({ bars, index, opacity }: { bars: SharedValue<number[]>; index: number; opacity: number }) {
  // Scaling skips layout, which matters with this many bars moving at once.
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: withTiming(bars.get()[index], { duration: FRAME_MS * 1.5 }) }],
  }));
  return <Animated.View style={[styles.bar, { opacity }, style]} />;
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: HEIGHT,
  },
  left: { flexDirection: 'row-reverse' },
  bar: { width: 3, height: HEIGHT, borderRadius: 1.5, backgroundColor: Palette.bar },
});

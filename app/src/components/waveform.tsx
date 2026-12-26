import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';

import { Palette } from '@/constants/theme';
import { BAR_COUNT, FRAME_MS } from '@/hooks/use-bars';

type WaveformProps = {
  bars: SharedValue<number[]>;
  /** The side of the mic it sits on. New sound starts at the mic and moves outwards. */
  side: 'left' | 'right';
  height?: number;
};

export function Waveform({ bars, side, height = 84 }: WaveformProps) {
  return (
    <View style={[styles.row, { height }, side === 'left' && styles.left]}>
      {Array.from({ length: BAR_COUNT }, (_, index) => (
        <Bar
          key={index}
          bars={bars}
          index={index}
          height={height}
          opacity={1 - (index / BAR_COUNT) * 0.8}
        />
      ))}
    </View>
  );
}

type BarProps = { bars: SharedValue<number[]>; index: number; height: number; opacity: number };

function Bar({ bars, index, height, opacity }: BarProps) {
  // Scaling skips layout, which matters with this many bars moving at once.
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: withTiming(bars.get()[index], { duration: FRAME_MS * 1.5 }) }],
  }));
  return <Animated.View style={[styles.bar, { height, opacity }, style]} />;
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: { flexDirection: 'row-reverse' },
  bar: { width: 3, borderRadius: 1.5, backgroundColor: Palette.bar },
});

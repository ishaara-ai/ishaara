import { useRef } from 'react';
import { useSharedValue } from 'react-native-reanimated';

/** How often a new bar arrives: once for each mic buffer. */
export const FRAME_MS = 100;

// Bar heights from 0 to 1, starting beside the mic.
const RESTING = [0.3, 0.45, 0.28, 0.6, 0.38, 0.72, 0.3, 0.55, 0.8, 0.42, 0.62, 0.3, 0.45, 0.22];
const FLAT = RESTING.map(() => 0.06);
export const BAR_COUNT = RESTING.length;

// Quieter than this is room noise, and close speech rarely gets above the top.
const QUIET_DB = -55;
const LOUD_DB = -15;

function toHeight(decibels: number) {
  return Math.min(1, Math.max(0.06, (decibels - QUIET_DB) / (LOUD_DB - QUIET_DB)));
}

/** The waveform. New sound starts at the mic and moves outwards. */
export function useBars() {
  const bars = useSharedValue(RESTING);
  const heights = useRef(RESTING);

  function show(next: number[]) {
    heights.current = next;
    bars.set(next);
  }

  return {
    bars,
    push: (decibels: number) => show([toHeight(decibels), ...heights.current.slice(0, -1)]),
    flatten: () => show(FLAT),
    rest: () => show(RESTING),
  };
}

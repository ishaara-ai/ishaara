import type { AudioRecorder } from 'expo-audio';
import { useEffect, useState } from 'react';
import { useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';

import type { ListenState } from '@/hooks/use-listen';

export const FRAME_MS = 60;

// Bar heights from 0 to 1, starting beside the mic.
const RESTING = [0.3, 0.45, 0.28, 0.6, 0.38, 0.72, 0.3, 0.55, 0.8, 0.42, 0.62, 0.3, 0.45, 0.22];
const FLAT = RESTING.map(() => 0.06);

// Quieter than this is room noise, and close speech rarely gets above the top.
const QUIET_DB = -42;
const LOUD_DB = -6;

function toHeight(decibels = -160) {
  const level = (decibels - QUIET_DB) / (LOUD_DB - QUIET_DB);
  return Math.min(1, Math.max(0.06, level));
}

/** Follows the mic while recording. Returns bar heights, and seconds recorded so far. */
export function useWaveform(
  status: ListenState['status'],
  recorder: AudioRecorder
): { bars: SharedValue<number[]>; seconds: number } {
  const bars = useSharedValue(RESTING);
  const [seconds, setSeconds] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (status === 'recording') {
      let heights = FLAT;
      bars.set(heights);
      // Android resets the level on every read, so this must stay the only reader.
      const timer = setInterval(() => {
        const { metering, durationMillis } = recorder.getStatus();
        heights = [toHeight(metering), ...heights.slice(0, -1)];
        bars.set(heights);
        setSeconds(Math.floor(durationMillis / 1000));
      }, FRAME_MS);
      return () => {
        clearInterval(timer);
        setSeconds(0);
      };
    }

    if (status === 'thinking') {
      if (reduceMotion) {
        bars.set(FLAT);
        return;
      }
      let frame = 0;
      const timer = setInterval(() => {
        frame += 1;
        bars.set(FLAT.map((_, i) => 0.2 + 0.12 * Math.sin(frame * 0.3 - i * 0.6)));
      }, FRAME_MS);
      return () => clearInterval(timer);
    }

    bars.set(RESTING);
  }, [status, recorder, bars, reduceMotion]);

  return { bars, seconds };
}

import { useSyncExternalStore } from 'react';

// Bar heights from 0 to 1, starting beside the mic.
const RESTING = [0.3, 0.45, 0.28, 0.6, 0.38, 0.72, 0.3, 0.55, 0.8, 0.42, 0.62, 0.3, 0.45, 0.22];
const FLAT = RESTING.map(() => 0.06);

// Quieter than this is room noise, and close speech rarely gets above the top.
const QUIET_DB = -55;
const LOUD_DB = -15;

let heights = RESTING;
const listeners = new Set<() => void>();

function show(next: number[]) {
  heights = next;
  listeners.forEach((listener) => listener());
}

function toHeight(decibels: number) {
  return Math.min(1, Math.max(0.06, (decibels - QUIET_DB) / (LOUD_DB - QUIET_DB)));
}

/** The waveform. New sound starts at the mic and moves outwards. */
export const bars = {
  push: (decibels: number) => show([toHeight(decibels), ...heights.slice(0, -1)]),
  flatten: () => show(FLAT),
  rest: () => show(RESTING),
};

/** Kept outside React's state, so ten changes a second only redraw the waveform. */
export function useBars() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => heights,
    () => RESTING
  );
}

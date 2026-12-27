import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { wakeServer } from '@/lib/api';
import { bars } from '@/lib/bars';
import { askForMic, closeMic, SAMPLE_RATE, startMic } from '@/lib/mic';
import { loudness, PauseDetector } from '@/lib/pause-detector';
import type { Problem } from '@/lib/turn';

/**
 * Keeps the mic on, and hands `onPhrase` the audio of each phrase: at every pause, and when
 * listening stops.
 */
export function useListen(onPhrase: (samples: Int16Array, sampleRate: number) => void) {
  const [listening, setListening] = useState(false);
  const [detector] = useState(() => new PauseDetector());
  // True from the tap until stop. State updates too late to stop a double tap.
  const active = useRef(false);
  const paused = useRef(false);

  useEffect(wakeServer, []);

  function onSamples(samples: Int16Array) {
    // Audio already on its way when the mic stopped.
    if (!active.current) return;
    const db = loudness(samples);
    bars.push(db);
    const phrase = detector.push(samples, SAMPLE_RATE, db);
    if (phrase) onPhrase(phrase, SAMPLE_RATE);
  }

  /** Resolves with a problem if the mic couldn't start. */
  async function start(): Promise<Problem | null> {
    if (active.current) return null;
    active.current = true;
    // Connects while the person speaks. The connection from page load may have closed.
    wakeServer();
    try {
      const problem = await askForMic();
      if (problem) {
        active.current = false;
        return problem;
      }
      detector.reset();
      bars.flatten();
      await startMic(onSamples);
      // Stopped while the mic was still starting.
      if (!active.current) {
        closeMic();
        bars.rest();
        return null;
      }
      setListening(true);
      return null;
    } catch {
      active.current = false;
      closeMic();
      bars.rest();
      return { message: "Couldn't start the mic. Please try again." };
    }
  }

  function stop() {
    if (!active.current) return;
    active.current = false;
    closeMic();
    setListening(false);
    bars.rest();
    const phrase = detector.flush();
    if (phrase) onPhrase(phrase, SAMPLE_RATE);
  }

  /** Turns the mic off until `resume`, which does nothing if it was already off. */
  function pause() {
    // One line can replace another while the mic is already off, or still coming back on.
    paused.current ||= active.current;
    stop();
  }

  async function resume(): Promise<Problem | null> {
    if (!paused.current) return null;
    paused.current = false;
    return start();
  }

  const leave = useEffectEvent(() => {
    paused.current = false;
    stop();
  });
  useEffect(() => {
    const onChange = () => {
      if (document.hidden) leave();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  // Phones turn the mic off when the screen sleeps, so keep it on while listening.
  useEffect(() => {
    if (!listening) return;
    const lock = navigator.wakeLock?.request('screen').catch(() => null);
    return () => {
      lock?.then((held) => held?.release());
    };
  }, [listening]);

  return { listening, start, stop, pause, resume };
}

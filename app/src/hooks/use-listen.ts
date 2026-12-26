import type { AudioStreamBuffer } from 'expo-audio';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useBars } from '@/hooks/use-bars';
import { wakeServer } from '@/lib/api';
import { askForMic, useMicStream } from '@/lib/mic';
import { loudness, PauseDetector } from '@/lib/pause-detector';
import type { Problem } from '@/lib/turn';

// What Saaras works best with. The phone may give a different rate if it has to.
const SAMPLE_RATE = 16000;

/**
 * Keeps the mic on, and hands `onPhrase` the audio of each phrase: at every pause, and when
 * listening stops.
 */
export function useListen(onPhrase: (samples: Int16Array, sampleRate: number) => void) {
  const [listening, setListening] = useState(false);
  const [detector] = useState(() => new PauseDetector());
  const { bars, push, flatten, rest } = useBars();
  // True from the tap until stop. State updates too late to stop a double tap.
  const active = useRef(false);
  const paused = useRef(false);
  const asking = useRef(false);
  const rate = useRef(SAMPLE_RATE);
  const { stream } = useMicStream({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    encoding: 'int16',
    onBuffer,
  });

  useEffect(wakeServer, []);

  function onBuffer({ data, sampleRate }: AudioStreamBuffer) {
    // Buffers already on their way when the mic stopped.
    if (!active.current) return;
    const samples = new Int16Array(data);
    const db = loudness(samples);
    rate.current = sampleRate;
    push(db);
    const phrase = detector.push(samples, sampleRate, db);
    if (phrase) onPhrase(phrase, sampleRate);
  }

  /** Resolves with a problem if the mic couldn't start. */
  async function start(): Promise<Problem | null> {
    if (active.current) return null;
    active.current = true;
    // Connects while the person speaks. The connection from app launch may have closed.
    wakeServer();
    try {
      // Android's permission prompt looks just like the user leaving the app.
      asking.current = true;
      const problem = await askForMic().finally(() => (asking.current = false));
      if (problem) {
        active.current = false;
        return problem;
      }
      detector.reset();
      flatten();
      await stream.start();
      // Stopped while the mic was still starting.
      if (!active.current) {
        stream.stop();
        return null;
      }
      setListening(true);
      return null;
    } catch {
      active.current = false;
      rest();
      return { message: "Couldn't start the mic. Please try again." };
    }
  }

  function stop() {
    if (!active.current) return;
    active.current = false;
    stream.stop();
    setListening(false);
    rest();
    const phrase = detector.flush();
    if (phrase) onPhrase(phrase, rate.current);
  }

  /** Turns the mic off until `resume`, which does nothing if it was already off. */
  function pause() {
    paused.current = listening;
    stop();
  }

  async function resume(): Promise<Problem | null> {
    if (!paused.current) return null;
    paused.current = false;
    return start();
  }

  const leave = useEffectEvent(() => {
    if (asking.current) return;
    paused.current = false;
    stop();
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') leave();
    });
    return () => subscription.remove();
  }, []);

  return { listening, bars, start, stop, pause, resume };
}

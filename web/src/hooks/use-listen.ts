import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { wakeServer } from '@/lib/server/api';
import { bars } from '@/hooks/use-bars';
import { LiveWords } from '@/lib/server/live';
import { askForMic, closeMic, SAMPLE_RATE, startMic } from '@/lib/audio/mic';
import { loudness, PauseDetector } from '@/lib/audio/pause-detector';
import type { Samples } from '@/lib/audio/pcm';

/** `waiting` while the mic is starting, or while the phone speaks. `blocked` if it isn't allowed. */
export type Mic = 'off' | 'blocked' | 'waiting' | 'on';

type Heard = {
  /** The words so far of the phrase being said. Empty if it was only a noise. */
  onWords: (id: number, text: string) => void;
  /** A phrase that may be over, or null if they went on talking. */
  onQuiet: (samples: Samples | null) => void;
  /** A finished phrase: at every pause, and when listening stops. */
  onPhrase: (id: number, samples: Samples) => void;
};

/** Keeps the mic on, and reports what is said. `onWords` must not change between renders. */
export function useListen({ onWords, onQuiet, onPhrase }: Heard) {
  const [mic, setMic] = useState<Mic>('off');
  const listening = mic === 'on';
  const [detector] = useState(() => new PauseDetector());
  const [live] = useState(() => new LiveWords(onWords));
  const phraseId = useRef(0);
  // True from the tap until stop. State updates too late to stop a double tap.
  const active = useRef(false);
  const paused = useRef(false);

  useEffect(wakeServer, []);

  function onSamples(samples: Samples) {
    // Audio already on its way when the mic stopped.
    if (!active.current) return;
    const db = loudness(samples);
    bars.push(db);
    const { talking, quiet } = detector;
    const phrase = detector.push(samples, SAMPLE_RATE, db);
    if (talking) {
      live.add(samples);
      if (!detector.talking) return finish(phrase);
      if (detector.quiet !== quiet) onQuiet(quiet ? null : detector.soFar());
    } else if (detector.talking) {
      // From the very first sound. Waiting to be sure it's speech would delay the first words.
      live.begin(++phraseId.current, detector.soFar());
      wakeServer();
    }
  }

  function finish(phrase: Samples | null) {
    live.end();
    if (phrase) onPhrase(phraseId.current, phrase);
    else onWords(phraseId.current, '');
  }

  async function start() {
    if (active.current) return;
    active.current = true;
    setMic('waiting');
    // Connects while the person speaks. The connection from page load may have closed.
    wakeServer();
    live.open();
    try {
      if (!(await askForMic())) {
        // Stopped while the browser was asking.
        if (!active.current) return;
        active.current = false;
        live.close();
        setMic('blocked');
        return;
      }
      detector.reset();
      bars.flatten();
      await startMic(onSamples);
      // Stopped while the mic was still starting.
      if (!active.current) {
        closeMic();
        bars.rest();
        return;
      }
      setMic('on');
    } catch {
      active.current = false;
      closeMic();
      live.close();
      bars.rest();
      setMic('off');
    }
  }

  /** Drops the phrase being said. The mic stays on, and what comes next is a new phrase. */
  function cut() {
    if (!active.current) return;
    detector.flush();
    // A new connection, so late words from the old one are ignored.
    live.close();
    live.open();
  }

  function stop() {
    paused.current = false;
    turnOff();
    setMic('off');
    live.close();
  }

  function turnOff() {
    if (!active.current) return;
    active.current = false;
    closeMic();
    bars.rest();
    if (detector.talking) finish(detector.flush());
  }

  /**
   * Turns the mic off until `resume`, which does nothing if it was already off. The connection
   * for live words stays, so they come just as fast afterwards.
   */
  function pause() {
    // One line can replace another while the mic is already off, or still coming back on.
    paused.current ||= active.current;
    turnOff();
    if (paused.current) setMic('waiting');
  }

  function resume() {
    if (!paused.current) return;
    paused.current = false;
    start();
  }

  const leave = useEffectEvent(() => stop());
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

  return { mic, start, stop, cut, pause, resume };
}

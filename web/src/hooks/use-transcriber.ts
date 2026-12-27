import { useRef } from 'react';

import { SAMPLE_RATE } from '@/lib/audio/mic';
import type { Samples } from '@/lib/audio/pcm';
import { transcribe } from '@/lib/server/api';

/** A phrase on its way to becoming text. `length` tells whether it's the same audio. */
type Sent = { length: number; text: Promise<string>; cancel: () => void };

function send(samples: Samples): Sent {
  const controller = new AbortController();
  const text = transcribe(samples, SAMPLE_RATE, controller.signal);
  // Handled when the phrase is over. This only stops an "unhandled" warning until then.
  text.catch(() => {});
  return { length: samples.length, text, cancel: () => controller.abort() };
}

type Written = {
  onText: (id: number, text: string) => void;
  onMissed: (id: number, error: unknown) => void;
};

/** Turns phrases into text. They are sent at once, but reported in the order they were said. */
export function useTranscriber({ onText, onMissed }: Written) {
  const queue = useRef(Promise.resolve());

  // Sent at the first sign of a pause, so the text is often ready by the time the pause is long
  // enough to end the phrase.
  const early = useRef<Sent | null>(null);

  // Finished phrases that haven't been reported yet.
  const waiting = useRef(new Set<Sent>());

  /** Takes a phrase that may be over, or null if they went on talking. */
  function sendEarly(samples: Samples | null) {
    early.current?.cancel();
    early.current = samples && send(samples);
  }

  /** Takes a finished phrase. */
  function write(id: number, samples: Samples) {
    // Any more talk would have made the phrase longer.
    const same = early.current?.length === samples.length ? early.current : null;
    if (!same) early.current?.cancel();
    const sent = same ?? send(samples);
    early.current = null;
    waiting.current.add(sent);
    queue.current = queue.current.then(async () => {
      try {
        const text = await sent.text;
        if (waiting.current.delete(sent)) onText(id, text);
      } catch (error) {
        if (waiting.current.delete(sent)) onMissed(id, error);
      }
    });
  }

  /** Forgets every phrase that hasn't been reported, so none of them turns up later. */
  function drop() {
    sendEarly(null);
    waiting.current.forEach((sent) => sent.cancel());
    waiting.current.clear();
    queue.current = Promise.resolve();
  }

  return { sendEarly, write, drop };
}

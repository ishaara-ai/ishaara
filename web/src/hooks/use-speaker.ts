import { useEffect, useRef } from 'react';

import { fetchSpeech, type Model, type Voice } from '@/lib/server/api';
import { prime, start } from '@/lib/audio/player';
import type { Draft } from '@/lib/talk/turn';

type Prepared = { draft: Draft; url: Promise<string>; ready: string | null; drop: () => void };

/** Fetches a clip without playing it. `drop` cancels it, or frees it if it already arrived. */
function prepare(draft: Draft, voice: Voice, model: Model): Prepared {
  const controller = new AbortController();
  const url = fetchSpeech(draft.text.trim(), draft.tone, voice, model, controller.signal).then(
    (clip) => URL.createObjectURL(clip)
  );
  const prepared: Prepared = {
    draft,
    url,
    ready: null,
    drop: () => {
      controller.abort();
      url.then((made) => URL.revokeObjectURL(made)).catch(() => {});
    },
  };
  url.then((made) => (prepared.ready = made)).catch(() => {});
  return prepared;
}

// Fetching at every letter would be a request for each one.
const TYPING_MS = 700;

/**
 * Plays lines, and only when asked to. The Pro clip for `draft` is fetched ahead, silently. While
 * it's being typed, that waits for a break.
 */
export function useSpeaker(draft: Draft | null, typed: boolean, voice: Voice) {
  const prepared = useRef<Prepared | null>(null);
  // Ends the current playback. The first argument says whether it reached the end.
  const finish = useRef<((played: boolean, error?: Error) => void) | null>(null);
  // Goes up with every line and every stop, so an older line knows it's no longer wanted.
  const run = useRef(0);

  useEffect(() => {
    if (!draft) return;
    let next: Prepared | null = null;
    const fetchAhead = () => (prepared.current = next = prepare(draft, voice, 'pro'));
    const timer = typed ? setTimeout(fetchAhead, TYPING_MS) : void fetchAhead();
    return () => {
      clearTimeout(timer);
      if (prepared.current === next) prepared.current = null;
      next?.drop();
    };
  }, [draft, typed, voice]);

  function stop() {
    run.current += 1;
    finish.current?.(false);
  }

  function playNow(url: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const halt = start(url, (error) => finish.current?.(!error, error));
      finish.current = (played, error) => {
        finish.current = null;
        halt();
        if (error) reject(error);
        else resolve(played);
      };
    });
  }

  /** Resolves with true once played to the end, or false if it was stopped or replaced. */
  function play(url: string): Promise<boolean> {
    stop();
    return playNow(url);
  }

  /** The same as `play`, for a sentence. */
  async function speakDraft(line: Draft, as = voice): Promise<boolean> {
    stop();
    const mine = run.current;
    const pro = prepared.current?.draft === line ? prepared.current : prepare(line, as, 'pro');
    let flash: Prepared | null = null;
    try {
      let url = pro.ready;
      if (!url) {
        prime();
        // Pro is slow or down, so play whichever voice arrives first.
        const backup = (flash = prepare(line, as, 'flash'));
        url = await Promise.any([pro.url, backup.url]).catch(() => backup.url);
      }
      return mine === run.current && (await playNow(url));
    } catch (error) {
      if (mine !== run.current) return false;
      throw error;
    } finally {
      flash?.drop();
      if (prepared.current !== pro) pro.drop();
    }
  }

  return { speakDraft, play, stop };
}

import { useEffect, useRef, useState } from 'react';

import { fetchSpeech, type Model, type Tone, type Voice } from '@/lib/server/api';
import { prime, start } from '@/lib/audio/player';
import type { Draft } from '@/lib/talk/turn';

type Prepared = {
  draft: Draft;
  url: Promise<string>;
  mood: Promise<Tone>;
  ready: string | null;
  drop: () => void;
};

/** Fetches a clip without playing it. `drop` cancels it, or frees it if it already arrived. */
function prepare(draft: Draft, voice: Voice, model: Model): Prepared {
  const controller = new AbortController();
  const speech = fetchSpeech(draft, voice, model, controller.signal);
  const url = speech.then(({ clip }) => URL.createObjectURL(clip));
  const prepared: Prepared = {
    draft,
    url,
    mood: speech.then(({ mood }) => mood),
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

// Flash can't show a mood, and isn't told of one, so Pro gets this long to arrive first. It
// usually needs less.
const MOOD_WAIT_MS = 1000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Plays lines, and only when asked to. The Pro clip for `draft` is fetched ahead, silently. While
 * it's being typed, that waits for a break.
 */
export function useSpeaker(draft: Draft | null, typed: boolean, voice: Voice) {
  const prepared = useRef<Prepared | null>(null);
  // The mood the server gave to a draft, once its clip is here.
  const [given, setGiven] = useState<{ draft: Draft; mood: Tone } | null>(null);
  // The last sentence seen, to tell typing from only a new mood.
  const lastText = useRef('');
  // Ends the current playback. The first argument says whether it reached the end.
  const finish = useRef<((played: boolean, error?: Error) => void) | null>(null);
  // Goes up with every line and every stop, so an older line knows it's no longer wanted.
  const run = useRef(0);

  useEffect(() => {
    if (!draft) return;
    let next: Prepared | null = null;
    const fetchAhead = () => {
      prepared.current = next = prepare(draft, voice, 'pro');
      next.mood.then((mood) => setGiven({ draft, mood })).catch(() => {});
    };
    const typing = typed && draft.text !== lastText.current;
    lastText.current = draft.text;
    const timer = typing ? setTimeout(fetchAhead, TYPING_MS) : void fetchAhead();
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
        // Pro is slow or down, so play whichever voice arrives first. Only a line that is
        // surely neutral doesn't wait a little for Pro.
        const backup = (flash = prepare(line, as, 'flash'));
        const held =
          line.mood === 'neutral' ? backup.url : wait(MOOD_WAIT_MS).then(() => backup.url);
        // If both fail, the backup's own error says why.
        const first = Promise.any([pro.url.catch(() => backup.url), held]);
        url = await first.catch(() => backup.url);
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

  const mood = given && given.draft === draft ? given.mood : null;
  return { speakDraft, play, stop, mood };
}

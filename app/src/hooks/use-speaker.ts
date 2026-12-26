import type { AudioSource } from 'expo-audio';
import { useEffect, useRef } from 'react';

import { usePlayer } from '@/hooks/use-player';
import { fetchSpeech, type Model } from '@/lib/api';
import type { SavedAudio } from '@/lib/saved-audio';
import type { Draft } from '@/lib/turn';

type Prepared = {
  draft: Draft;
  clip: Promise<SavedAudio>;
  ready: SavedAudio | null;
  drop: () => void;
};

/** Fetches a clip without playing it. `drop` cancels it, or deletes it if it already arrived. */
function prepare(draft: Draft, model: Model): Prepared {
  const controller = new AbortController();
  const clip = fetchSpeech(draft.text, draft.tone, model, controller.signal);
  const prepared: Prepared = {
    draft,
    clip,
    ready: null,
    drop: () => {
      controller.abort();
      clip.then((file) => file.delete()).catch(() => {});
    },
  };
  clip.then((file) => (prepared.ready = file)).catch(() => {});
  return prepared;
}

/** Plays lines, and only when asked to. The Pro clip for `draft` is fetched ahead, silently. */
export function useSpeaker(draft: Draft | null) {
  const player = usePlayer();
  const prepared = useRef<Prepared | null>(null);
  // Ends the current playback. The argument says whether it reached the end.
  const finish = useRef<((played: boolean, error?: Error) => void) | null>(null);
  // Goes up with every line and every stop, so an older line knows it's no longer wanted.
  const run = useRef(0);

  useEffect(() => {
    if (!draft) return;
    const next = prepare(draft, 'pro');
    prepared.current = next;
    return () => {
      if (prepared.current === next) prepared.current = null;
      next.drop();
    };
  }, [draft]);

  function stop() {
    run.current += 1;
    finish.current?.(false);
  }

  function playNow(source: AudioSource): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const halt = player.start(source, (error) => finish.current?.(!error, error));
      finish.current = (played, error) => {
        finish.current = null;
        halt();
        if (error) reject(error);
        else resolve(played);
      };
    });
  }

  /** Resolves with true once played to the end, or false if it was stopped or replaced. */
  function play(source: AudioSource): Promise<boolean> {
    stop();
    return playNow(source);
  }

  /** The same as `play`, for a sentence. */
  async function speakDraft(line: Draft): Promise<boolean> {
    stop();
    player.prime();
    const mine = run.current;
    const pro = prepared.current?.draft === line ? prepared.current : prepare(line, 'pro');
    let flash: Prepared | null = null;
    try {
      let clip = pro.ready;
      if (!clip) {
        // Pro is slow or down, so play whichever voice arrives first.
        flash = prepare(line, 'flash');
        clip = await Promise.any([pro.clip, flash.clip]).catch(() => flash!.clip);
      }
      return mine === run.current && (await playNow({ uri: clip.uri }));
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

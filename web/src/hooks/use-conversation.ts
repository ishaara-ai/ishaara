import { useEffect, useReducer, useRef } from 'react';

import { useListen } from '@/hooks/use-listen';
import { useSpeaker } from '@/hooks/use-speaker';
import { ApiError, compose, suggest, transcribe, VOICE, type Suggestion } from '@/lib/api';
import { PHRASES, phraseUrl, type Phrase } from '@/lib/phrases';
import { keep } from '@/lib/player';
import { START, turnReducer, type Problem, type TurnAction } from '@/lib/turn';

type SpeakAction = Extract<TurnAction, { type: 'speak' }>;

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

/** Runs the whole conversation: listen, suggest answers, build a sentence, speak it. */
export function useConversation() {
  const [state, dispatch] = useReducer(turnReducer, START);
  const { heard, question, history, shown, wanted, more, picks, draft } = state;

  // Phrases are sent at once but added in the order they were said.
  const queue = useRef(Promise.resolve());

  const listen = useListen(onPhrase);
  const speaker = useSpeaker(draft);

  useEffect(() => {
    // One that can't be downloaded now is fetched when it's tapped.
    for (const phrase of PHRASES) keep(phraseUrl(phrase, VOICE)).catch(() => {});
  }, []);

  function onPhrase(samples: Int16Array, sampleRate: number) {
    dispatch({ type: 'phrase' });
    const text = transcribe(samples, sampleRate);
    // Handled in the queue below. This only stops an "unhandled" warning while it waits.
    text.catch(() => {});
    queue.current = queue.current.then(async () => {
      try {
        dispatch({ type: 'heard', text: await text });
      } catch (error) {
        // Background noise often has no words in it, which isn't worth an error.
        const noise = error instanceof ApiError && error.code === 'no_speech';
        const message = `${messageOf(error)} Some words were missed.`;
        dispatch({ type: 'missed', problem: noise ? null : { message } });
      }
    });
  }

  useEffect(() => {
    if (!wanted || !heard) return;
    const controller = new AbortController();
    suggest(heard, history, more ? shown : [], controller.signal).then(
      (suggestions) => {
        if (!controller.signal.aborted) dispatch({ type: 'suggested', heard, suggestions });
      },
      (error) => {
        if (controller.signal.aborted) return;
        dispatch({ type: 'suggestFailed', message: messageOf(error) });
      }
    );
    return () => controller.abort();
  }, [wanted, heard, history, more, shown]);

  const joining = picks.length > 1 && draft === null;
  useEffect(() => {
    if (!joining) return;
    const controller = new AbortController();
    const lines = picks.map((pick) => pick.text);
    compose(question, history, lines, controller.signal)
      // Said one after another, the picks still mean what the user chose.
      .catch(() => lines.join(' '))
      .then((text) => {
        if (!controller.signal.aborted) dispatch({ type: 'composed', text });
      });
    return () => controller.abort();
  }, [joining, picks, question, history]);

  async function openMic(open: () => Promise<Problem | null>) {
    const problem = await open();
    if (problem) dispatch({ type: 'problem', problem });
  }

  function toggleListening() {
    if (listen.listening) {
      listen.stop();
      dispatch({ type: 'ended' });
    } else {
      dispatch({ type: 'problem', problem: null });
      openMic(listen.start);
    }
  }

  /** Turns the mic off while the phone talks, so it doesn't hear itself, then back on. */
  async function say(line: SpeakAction, play: () => Promise<boolean>) {
    listen.pause();
    dispatch(line);
    try {
      // Whatever stopped it has already tidied up.
      if (!(await play())) return;
      dispatch({ type: 'spoken' });
    } catch (error) {
      dispatch({ type: 'silenced', problem: { message: messageOf(error) } });
    }
    openMic(listen.resume);
  }

  function speak() {
    if (!draft) return;
    say({ type: 'speak', text: draft.text, from: 'draft' }, () => speaker.speakDraft(draft));
  }

  function speakPhrase(phrase: Phrase) {
    const from = phrase.answers ? 'answer' : 'hold';
    say({ type: 'speak', text: phrase.text[VOICE], from }, () =>
      speaker.play(phraseUrl(phrase, VOICE))
    );
  }

  function stopSpeaking() {
    speaker.stop();
    dispatch({ type: 'silenced', problem: null });
    openMic(listen.resume);
  }

  return {
    state,
    joining,
    listening: listen.listening,
    toggleListening,
    toggle: (suggestion: Suggestion) => dispatch({ type: 'toggle', suggestion }),
    more: () => dispatch({ type: 'more' }),
    retry: () => dispatch({ type: 'retry' }),
    edit: (text: string) => dispatch({ type: 'edited', text }),
    speak,
    speakPhrase,
    stopSpeaking,
  };
}

export type Conversation = ReturnType<typeof useConversation>;

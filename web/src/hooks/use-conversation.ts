import { useEffect, useReducer, useRef } from 'react';

import { useListen } from '@/hooks/use-listen';
import { useSpeaker } from '@/hooks/use-speaker';
import { ApiError, compose, suggest, transcribe, VOICE, type Tone } from '@/lib/api';
import { SAMPLE_RATE } from '@/lib/mic';
import { PHRASES, phraseUrl, type Phrase } from '@/lib/phrases';
import { keep } from '@/lib/player';
import { askingAbout, START, turnReducer, type Problem, type TurnAction } from '@/lib/turn';

/** A phrase on its way to becoming text. `length` tells whether it's the same audio. */
type Sent = { length: number; text: Promise<string>; cancel: () => void };

function send(samples: Int16Array<ArrayBuffer>): Sent {
  const controller = new AbortController();
  const text = transcribe(samples, SAMPLE_RATE, controller.signal);
  // Handled when the phrase is over. This only stops an "unhandled" warning until then.
  text.catch(() => {});
  return { length: samples.length, text, cancel: () => controller.abort() };
}

type SpeakAction = Extract<TurnAction, { type: 'speak' }>;

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

// The reply sheet has room for this many. The rest can still come up under "More options".
const MAX_ANSWERS = 5;

// Without new talk for this long, an old line is no longer worth interrupting.
const QUIET_AFTER_MS = 60_000;

const HOLD = PHRASES.find((phrase) => !phrase.answers)!;

/** Runs the whole conversation: listen, suggest answers, build a sentence, speak it. */
export function useConversation() {
  const [state, dispatch] = useReducer(turnReducer, START);
  const { question, shown, wanted, more, picks, draft } = state;
  const asking = askingAbout(state);
  const answered = state.target?.text ?? question;
  const context = state.target?.before ?? state.history;
  const heardAt = useRef(0);

  // Phrases are sent at once but added in the order they were said.
  const queue = useRef(Promise.resolve());

  // Sent at the first sign of a pause, so the text is often ready by the time the pause is long
  // enough to end the phrase.
  const early = useRef<Sent | null>(null);

  const listen = useListen({
    onWords: (id, text) => dispatch({ type: 'words', id, text }),
    onQuiet,
    onPhrase,
  });
  const speaker = useSpeaker(draft);

  useEffect(() => {
    // One that can't be downloaded now is fetched when it's tapped.
    for (const phrase of PHRASES) keep(phraseUrl(phrase, VOICE)).catch(() => {});
  }, []);

  function onQuiet(samples: Int16Array<ArrayBuffer> | null) {
    early.current?.cancel();
    early.current = samples && send(samples);
  }

  function onPhrase(id: number, samples: Int16Array<ArrayBuffer>) {
    dispatch({ type: 'phrase' });
    // Any more talk would have made the phrase longer.
    if (early.current?.length !== samples.length) onQuiet(samples);
    const { text } = early.current!;
    early.current = null;
    queue.current = queue.current.then(async () => {
      try {
        dispatch({ type: 'heard', id, text: await text });
        heardAt.current = Date.now();
        dispatch({ type: 'offer' });
      } catch (error) {
        // Background noise often has no words in it, which isn't worth an error.
        const noise = error instanceof ApiError && error.code === 'no_speech';
        const message = `${messageOf(error)} Some words were missed.`;
        dispatch({ type: 'missed', id, problem: noise ? null : { message } });
      }
    });
  }

  useEffect(() => {
    if (!wanted || !asking) return;
    const controller = new AbortController();
    suggest(asking, context, more ? shown : [], controller.signal).then(
      (found) => {
        const suggestions = found.slice(0, MAX_ANSWERS);
        if (!controller.signal.aborted) dispatch({ type: 'suggested', heard: asking, suggestions });
      },
      (error) => {
        if (controller.signal.aborted) return;
        dispatch({ type: 'suggestFailed', message: messageOf(error) });
      }
    );
    return () => controller.abort();
  }, [wanted, asking, context, more, shown]);

  const joining = picks.length > 1 && draft === null;
  useEffect(() => {
    if (!joining) return;
    const controller = new AbortController();
    const lines = picks.map((pick) => pick.text);
    compose(answered, context, lines, controller.signal)
      // Said one after another, the picks still mean what the user chose.
      .catch(() => lines.join(' '))
      .then((text) => {
        if (!controller.signal.aborted) dispatch({ type: 'composed', text });
      });
    return () => controller.abort();
  }, [joining, picks, answered, context]);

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
      // Something they asked while it was playing.
      dispatch({ type: 'offer' });
    } catch (error) {
      dispatch({ type: 'silenced', problem: { message: messageOf(error) } });
    }
    openMic(listen.resume);
  }

  function speak() {
    if (!draft) return;
    say({ type: 'speak', text: draft.text, from: 'draft' }, () => speaker.speakDraft(draft));
  }

  /** Speaks a line straight away. A `hold` line only keeps the user's place in the talk. */
  function speakNow(text: string, tone: Tone, from: 'draft' | 'hold') {
    say({ type: 'speak', text, from }, () => speaker.speakDraft({ text, tone }));
  }

  /** Asks for a moment and offers things to say. In a quiet room, it goes straight to typing. */
  function interrupt() {
    const talking = state.heard !== '' && Date.now() - heardAt.current < QUIET_AFTER_MS;
    dispatch({ type: 'show', panel: talking ? 'guesses' : 'typing' });
    if (talking) speakPhrase(HOLD);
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
    dispatch,
    interrupt,
    speakNow,
    speak,
    speakPhrase,
    stopSpeaking,
  };
}

export type Conversation = ReturnType<typeof useConversation>;

import { useEffect, useReducer, useRef } from 'react';

import { useListen } from '@/hooks/use-listen';
import { useSpeaker } from '@/hooks/use-speaker';
import { useTranscriber } from '@/hooks/use-transcriber';
import { keep } from '@/lib/audio/player';
import { ApiError, compose, messageOf, suggest, VOICE } from '@/lib/server/api';
import { HOLD, PHRASES, phraseUrl, type Phrase } from '@/lib/talk/phrases';
import {
  askingAbout,
  joinPicks,
  MAX_ANSWERS,
  START,
  turnReducer,
  type Draft,
  type Problem,
  type TurnAction,
} from '@/lib/talk/turn';

type SpeakAction = Extract<TurnAction, { type: 'speak' }>;

// Without new talk for this long, an old line is no longer worth interrupting.
const QUIET_AFTER_MS = 60_000;

// How long "New talk" can be undone, if nobody speaks before then.
const UNDO_MS = 6000;

/** Runs the whole conversation: listen, suggest answers, build a sentence, speak it. */
export function useConversation() {
  const [state, dispatch] = useReducer(turnReducer, START);
  const { question, shown, wanted, more, picks, draft, previous } = state;
  const asking = askingAbout(state);
  const answered = state.target?.text ?? question;
  const context = state.target?.before ?? state.history;
  const heardAt = useRef(0);

  const transcriber = useTranscriber({
    onText: (id, text) => {
      dispatch({ type: 'heard', id, text });
      heardAt.current = Date.now();
      dispatch({ type: 'offer' });
    },
    onMissed: (id, error) => {
      // Background noise often has no words in it, which isn't worth an error.
      const noise = error instanceof ApiError && error.code === 'no_speech';
      const message = `${messageOf(error)} Some words were missed.`;
      dispatch({ type: 'missed', id, problem: noise ? null : { message } });
    },
  });
  const listen = useListen({
    onWords: (id, text) => dispatch({ type: 'words', id, text }),
    onQuiet: transcriber.sendEarly,
    onPhrase: (id, samples) => {
      dispatch({ type: 'phrase' });
      transcriber.write(id, samples);
    },
  });
  const speaker = useSpeaker(draft);

  useEffect(() => {
    // One that can't be downloaded now is fetched when it's tapped.
    for (const phrase of PHRASES) keep(phraseUrl(phrase, VOICE)).catch(() => {});
  }, []);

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
      .catch(() => joinPicks(picks))
      .then((text) => {
        if (!controller.signal.aborted) dispatch({ type: 'composed', text });
      });
    return () => controller.abort();
  }, [joining, picks, answered, context]);

  useEffect(() => {
    if (!previous) return;
    const timer = setTimeout(() => dispatch({ type: 'forget' }), UNDO_MS);
    return () => clearTimeout(timer);
  }, [previous]);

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

  /** Leaves this talk behind and listens for the next one. */
  function newTalk() {
    listen.cut();
    transcriber.drop();
    dispatch({ type: 'newTalk' });
    // Does nothing if the mic is already on.
    openMic(listen.start);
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

  /** Speaks a line straight away. A `hold` line only keeps the user's place in the talk. */
  function speakNow(line: Draft, from: 'draft' | 'hold') {
    say({ type: 'speak', text: line.text, from }, () => speaker.speakDraft(line));
  }

  function speak() {
    // The same object, since that's how the speaker finds the clip it already fetched.
    if (draft) speakNow(draft, 'draft');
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
    newTalk,
    dispatch,
    interrupt,
    speakNow,
    speak,
    speakPhrase,
    stopSpeaking,
  };
}

export type Conversation = ReturnType<typeof useConversation>;

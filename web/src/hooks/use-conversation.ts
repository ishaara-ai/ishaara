import { useEffect, useReducer, useState } from 'react';

import { useListen } from '@/hooks/use-listen';
import { useSpeaker } from '@/hooks/use-speaker';
import { useVoice } from '@/hooks/use-stored';
import { useTranscriber } from '@/hooks/use-transcriber';
import { keep } from '@/lib/audio/player';
import { ApiError, compose, suggest } from '@/lib/server/api';
import { HOLD, PHRASES, phraseUrl, type Phrase } from '@/lib/talk/phrases';
import {
  askingAbout,
  hasNewTalk,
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

// How long ending a talk can be undone.
const UNDO_MS = 8000;

function problemOf(error: unknown): Problem {
  const code = error instanceof ApiError ? error.code : '';
  if (code === 'offline') return 'offline';
  return code === 'nothing_new' ? 'nothingNew' : 'failed';
}

/** Runs the whole conversation: listen, suggest answers, build a sentence, speak it. */
export function useConversation() {
  const [state, dispatch] = useReducer(turnReducer, START);
  const { question, shown, wanted, more, picks, draft, edited, previous, problem } = state;
  const voice = useVoice();
  const asking = askingAbout(state);
  const context = state.target?.before ?? state.history;
  // Nobody asked anything when the user starts a topic, so there is nothing to answer.
  const answered = state.target ? asking : question;

  const transcriber = useTranscriber({
    onText: (id, text) => {
      dispatch({ type: 'heard', id, text });
      dispatch({ type: 'offer' });
    },
    onMissed: (id, error) => {
      // Background noise often has no words in it, which isn't worth an error.
      const noise = error instanceof ApiError && error.code === 'no_speech';
      const offline = problemOf(error) === 'offline';
      dispatch({ type: 'missed', id, problem: noise ? null : offline ? 'offline' : 'missed' });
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
  const speaker = useSpeaker(draft, edited, voice);

  // Changes with everything family says. The room is quiet once it has stayed the same for long, or
  // while there is nothing new to interrupt.
  const heardLines = state.lines.filter((line) => line.who === 'family');
  const lastHeard = `${heardLines.at(-1)?.id ?? 0} ${state.live.at(-1)?.text ?? ''}`;
  const [quietSince, setQuietSince] = useState('');
  const quiet = !hasNewTalk(state) || quietSince === lastHeard;
  useEffect(() => {
    const timer = setTimeout(() => setQuietSince(lastHeard), QUIET_AFTER_MS);
    return () => clearTimeout(timer);
  }, [lastHeard]);

  useEffect(() => {
    // One that can't be downloaded now is fetched when it's tapped.
    for (const phrase of PHRASES) keep(phraseUrl(phrase, voice)).catch(() => {});
  }, [voice]);

  useEffect(() => {
    if (!wanted || !asking) return;
    const controller = new AbortController();
    suggest(asking, context, voice, more ? shown : [], controller.signal).then(
      (found) => {
        const suggestions = found.slice(0, MAX_ANSWERS);
        if (!controller.signal.aborted) dispatch({ type: 'suggested', heard: asking, suggestions });
      },
      (error) => {
        if (controller.signal.aborted) return;
        dispatch({ type: 'suggestFailed', problem: problemOf(error) });
      }
    );
    return () => controller.abort();
  }, [wanted, asking, context, voice, more, shown]);

  // The answers that failed without internet come by themselves once it's back.
  const failedOffline = problem === 'offline';
  useEffect(() => {
    if (!failedOffline) return;
    const retry = () => dispatch({ type: 'retry' });
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failedOffline]);

  const joining = picks.length > 1 && draft === null;
  useEffect(() => {
    if (!joining) return;
    const controller = new AbortController();
    const lines = picks.map((pick) => pick.text);
    const joined = answered
      ? compose(answered, context, voice, lines, controller.signal)
      : Promise.resolve(joinPicks(picks));
    joined
      .catch(() => joinPicks(picks))
      .then((text) => {
        if (!controller.signal.aborted) dispatch({ type: 'composed', text });
      });
    return () => controller.abort();
  }, [joining, picks, answered, context, voice]);

  useEffect(() => {
    if (!previous) return;
    const timer = setTimeout(() => dispatch({ type: 'forget' }), UNDO_MS);
    return () => clearTimeout(timer);
  }, [previous]);

  /** Starts a talk. It has to be called from a tap, or the browser won't turn the mic on. */
  function begin(panel: 'closed' | 'reply') {
    dispatch({ type: 'begin', panel });
    listen.start();
  }

  /** Also clears an old problem, which would otherwise come back once the mic is on. */
  function turnOnMic() {
    dispatch({ type: 'retry' });
    listen.start();
  }

  /** Leaves this talk, with a moment to come back to it. */
  function end() {
    speaker.stop();
    listen.cut();
    listen.stop();
    transcriber.drop();
    dispatch({ type: 'end' });
  }

  function undoEnd() {
    dispatch({ type: 'undo' });
    listen.start();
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
      dispatch({ type: 'silenced', problem: problemOf(error) });
    }
    listen.resume();
  }

  /** Speaks a line straight away. */
  function speakNow(line: Draft) {
    const text = line.text.trim();
    say({ type: 'speak', text, from: 'draft' }, () => speaker.speakDraft(line));
  }

  function speak() {
    // The same object, since that's how the speaker finds the clip it already fetched.
    if (draft) speakNow(draft);
  }

  /** Asks for a moment and offers things to say. In a quiet room, it's a new topic instead. */
  function interrupt() {
    dispatch({ type: 'show', panel: quiet ? 'reply' : 'guesses' });
    if (!quiet) speakPhrase(HOLD);
  }

  function speakPhrase(phrase: Phrase) {
    const from = phrase.answers ? 'answer' : 'hold';
    say({ type: 'speak', text: phrase.text[voice], from }, () =>
      speaker.play(phraseUrl(phrase, voice))
    );
  }

  function stopSpeaking() {
    speaker.stop();
    dispatch({ type: 'silenced', problem: null });
    listen.resume();
  }

  return {
    state,
    joining,
    /** How the sentence will sound, once that's worked out. */
    detected: speaker.mood,
    quiet,
    mic: listen.mic,
    turnOnMic,
    begin,
    end,
    undoEnd,
    dispatch,
    interrupt,
    speakNow,
    speak,
    speakPhrase,
    stopSpeaking,
  };
}

export type Conversation = ReturnType<typeof useConversation>;

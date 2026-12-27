import { useState, type KeyboardEvent } from 'react';

import { Button } from '@/components/button';
import { VoiceIcon } from '@/components/icons';
import { Sheet } from '@/components/sheet';
import type { Conversation } from '@/hooks/use-conversation';
import { ownWords } from '@/lib/turn';

// What the server accepts for one spoken line.
const MAX_LENGTH = 400;

const OPENERS = ['Ek baat bolun?', 'Kuch poochna hai.'];

/** For the user's own words: a new topic, words added to a reply, or a changed sentence. */
export function TypeSheet({ conversation }: { conversation: Conversation }) {
  const { state, dispatch, speakNow } = conversation;
  const replying = state.target !== null;
  const editing = state.panel === 'editing';
  const [initial] = useState(
    () => (replying && !editing ? ownWords(state) : state.draft?.text) ?? ''
  );
  const [text, setText] = useState(initial);
  const words = text.trim();

  /** Keeps what was typed, so folding the sheet never loses it. */
  function keep() {
    // Saving the same words again would undo the answers they were joined from.
    if (words === initial.trim()) return;
    dispatch({ type: replying && !editing ? 'typed' : 'edited', text });
  }

  function done() {
    if (replying) {
      keep();
      dispatch({ type: 'show', panel: 'reply' });
    } else if (words) {
      // Kept first, so Stop or a failed voice brings it back.
      keep();
      speakNow(words, 'neutral', 'draft');
    }
  }

  function fold() {
    // Only "Use this sentence" can clear a sentence. Folding an empty box leaves it as it was.
    if (!editing || words) keep();
    dispatch(replying ? { type: 'show', panel: 'reply' } : { type: 'fold' });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') fold();
    // Enter never speaks. Hindi keyboards also use it to pick a word.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (replying) done();
    }
  }

  return (
    <Sheet
      label="Type your own words"
      onFold={fold}
      title={
        <p className="text-[21px] leading-7 font-medium">
          {editing
            ? 'Change your sentence'
            : replying
              ? 'Add your own words'
              : 'What do you want to say?'}
        </p>
      }>
      {!replying &&
        !words &&
        OPENERS.map((opener) => (
          <Button
            key={opener}
            kind="field"
            aria-label={`Say now: ${opener}`}
            // Keeps the keyboard open.
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => speakNow(opener, 'neutral', 'hold')}
            className="flex min-h-15 shrink-0 items-center gap-3.5 rounded-[18px] px-4 text-left text-[23px]">
            <VoiceIcon />
            {opener}
          </Button>
        ))}
      <textarea
        aria-label="Type a few words"
        autoFocus
        rows={2}
        enterKeyHint={replying ? 'done' : undefined}
        placeholder="Type in Hindi or Hinglish"
        maxLength={MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="w-full shrink-0 resize-none rounded-[18px] border-3 border-reply-text bg-reply-field px-4 py-2.5 text-2xl leading-[33px] font-medium placeholder:text-reply-text-soft"
      />
      {replying ? (
        <Button
          kind="solid"
          disabled={!words && !state.draft && !ownWords(state)}
          onClick={done}
          className="min-h-17 shrink-0 rounded-[18px] text-2xl">
          {editing ? 'Use this sentence' : 'Add to my sentence'}
        </Button>
      ) : (
        <Button
          kind="voice"
          disabled={!words}
          onClick={done}
          className="min-h-19 shrink-0 rounded-[20px] text-[30px]">
          Speak it
        </Button>
      )}
    </Sheet>
  );
}

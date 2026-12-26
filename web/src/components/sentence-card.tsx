import { useState, type KeyboardEvent } from 'react';

import { Tile } from '@/components/tile';
import type { TurnState } from '@/lib/turn';

// What the server accepts for one spoken line.
const MAX_LENGTH = 400;

const TITLE = 'text-[15px] leading-5 font-medium text-ink-soft';
const BOX = 'min-h-22 w-full rounded-[14px] border-[1.5px] bg-white px-4 py-3';

type SentenceCardProps = {
  state: TurnState;
  joining: boolean;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  onEdit: (text: string) => void;
  onSpeak: () => void;
  onStop: () => void;
};

/** The sentence that will be spoken. Nothing is heard until Speak is tapped. */
export function SentenceCard(props: SentenceCardProps) {
  const { state, joining, editing, onEditing, onSpeak, onStop } = props;
  const { draft, speaking } = state;
  if (editing) return <Editor {...props} />;

  const text = (speaking ?? draft)?.text;
  return (
    <section className="flex shrink-0 flex-col gap-2">
      <h2 className={TITLE}>{speaking ? 'Speaking' : 'Your sentence'}</h2>
      <div
        aria-live="polite"
        className={`${BOX} flex items-center ${speaking ? 'border-indigo' : 'border-line'}`}>
        {text ? (
          <p
            className={`font-speech ${speaking ? 'text-[28px] leading-[42px]' : 'text-[21px] leading-8'}`}>
            {text}
          </p>
        ) : (
          <p className="text-[17px] leading-6 text-ink-soft">
            {joining ? 'Joining your answers…' : 'Pick one or more answers, or type your own.'}
          </p>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Tile disabled={speaking !== null || joining} onClick={() => onEditing(true)}>
          {draft ? 'Change it' : 'Type'}
        </Tile>
        {speaking ? (
          <Tile kind="main" onClick={onStop} className="col-span-2">
            Stop
          </Tile>
        ) : (
          <Tile kind="main" disabled={!draft} onClick={onSpeak} className="col-span-2">
            Speak
          </Tile>
        )}
      </div>
    </section>
  );
}

function Editor({ state, onEditing, onEdit }: SentenceCardProps) {
  const [text, setText] = useState(state.draft?.text ?? '');

  function done() {
    if (text.trim() !== (state.draft?.text ?? '')) onEdit(text);
    onEditing(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    // Hindi keyboards also use Enter to pick a word.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      done();
    }
    if (event.key === 'Escape') onEditing(false);
  }

  return (
    <section className="flex shrink-0 flex-col gap-2">
      <label htmlFor="sentence" className={TITLE}>
        Your sentence
      </label>
      <textarea
        id="sentence"
        autoFocus
        rows={2}
        enterKeyHint="done"
        placeholder="Type in Hindi or Hinglish"
        maxLength={MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className={`${BOX} resize-none border-indigo font-speech text-[21px] leading-8 placeholder:text-ink-soft focus-visible:outline-offset-0`}
      />
      <div className="grid grid-cols-3 gap-2">
        <Tile onClick={() => onEditing(false)}>Cancel</Tile>
        <Tile kind="main" onClick={done} className="col-span-2">
          Done
        </Tile>
      </div>
    </section>
  );
}

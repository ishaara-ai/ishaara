import { useRef, useState } from 'react';

import { MoodChip, MoodList } from '@/components/reply/mood';
import { SentenceBox } from '@/components/reply/sentence-box';
import { Button, keepKeyboard } from '@/components/ui/button';
import { WaveIcon } from '@/components/ui/icons';
import { Sheet } from '@/components/ui/sheet';
import type { Conversation } from '@/hooks/use-conversation';
import { useProfile, useWords } from '@/hooks/use-stored';
import { openersIn, PHRASES } from '@/lib/talk/phrases';
import { hasAnswer, isPicked, joinPicks, MAX_ANSWERS, type TurnState } from '@/lib/talk/turn';

const CHIP =
  'min-h-14 rounded-full px-2 text-[22px] short:min-h-12.5 short:text-xl short:nth-[n+5]:hidden';

/**
 * Makes one sentence: an answer to a line, something to add to the user's own line, or a new
 * topic. Nothing is heard until "Speak it" is tapped.
 */
export function ReplySheet({ conversation }: { conversation: Conversation }) {
  const { state, joining, detected, dispatch, speak, speakPhrase } = conversation;
  const { target, picks, draft, wanted } = state;
  const words = useWords();
  const language = useProfile()?.language ?? 'en';
  const box = useRef<HTMLTextAreaElement>(null);
  // True while a keyboard covers the lower part of the screen.
  const [typing, setTyping] = useState(false);
  // True while the moods stand in place of the answers.
  const [choosing, setChoosing] = useState(false);

  const answers = target ? state.suggestions : openersIn(language);
  const loading = target !== null && wanted && answers.length === 0;
  // No answers came, for example without internet. These clips are saved on the page.
  const stuck = target !== null && !wanted && answers.length === 0;

  function fold() {
    // The first tap only puts the keyboard away.
    if (typing) box.current?.blur();
    else dispatch({ type: 'fold' });
  }

  return (
    <Sheet onFold={fold} title={<Title target={target} />}>
      <SentenceBox
        box={box}
        text={draft?.text ?? joinPicks(picks)}
        joining={joining}
        onEdit={(text) => dispatch({ type: 'edited', text })}
        onTyping={setTyping}
        onFold={fold}
      />

      {!typing && choosing && (
        <MoodList
          mood={state.mood}
          onChoose={(mood) => {
            dispatch({ type: 'mood', mood });
            setChoosing(false);
          }}
        />
      )}

      {!typing && !choosing && (
        <div aria-busy={loading} className="grid shrink-0 grid-cols-2 gap-2.5 short:gap-2">
          {answers.map((item) => {
            const picked = isPicked(state, item);
            return (
              <Button
                key={item.text}
                kind={picked ? 'picked' : 'plain'}
                aria-label={`${item.label}. ${item.text}`}
                aria-pressed={picked}
                onClick={() => dispatch({ type: 'toggle', suggestion: item })}
                className={CHIP}>
                {item.label}
              </Button>
            );
          })}
          {loading &&
            // Holds the place of the answers, so nothing jumps when they arrive.
            Array.from({ length: MAX_ANSWERS }, (_, index) => (
              <span
                key={index}
                role={index === 0 ? 'status' : undefined}
                className={`${CHIP} animate-pulse bg-surface/40`}>
                {index === 0 && <span className="sr-only">{words.finding}</span>}
              </span>
            ))}
          {stuck &&
            PHRASES.map((phrase) => (
              <Button
                key={phrase.label}
                kind="plain"
                onClick={() => speakPhrase(phrase)}
                className={`flex items-center justify-center gap-2 ${CHIP}`}>
                <WaveIcon className="size-6 text-voice" />
                {phrase.label}
              </Button>
            ))}
        </div>
      )}

      {!typing && (
        <MoodChip
          mood={state.mood ?? detected}
          open={choosing}
          onToggle={() => setChoosing(!choosing)}
        />
      )}

      <div className="flex shrink-0 gap-3">
        <LeftButton conversation={conversation} typing={typing} />
        <Button
          kind="voice"
          disabled={!draft}
          onMouseDown={keepKeyboard}
          onClick={() => {
            box.current?.blur();
            speak();
          }}
          className="flex min-h-18 basis-57.5 items-center justify-center gap-3 rounded-full px-3 text-[26px] short:min-h-15.5 short:basis-50 short:text-2xl">
          <WaveIcon />
          {words.speakIt}
        </Button>
      </div>
    </Sheet>
  );
}

function Title({ target }: { target: TurnState['target'] }) {
  const words = useWords();
  if (!target) {
    return <p className="text-[22px] leading-[30px] font-semibold">{words.whatToSay}</p>;
  }
  const own = target.who === 'user';
  const size = target.text.length > 50 ? 'text-[22px]' : 'text-[26px] short:text-2xl';
  return (
    <>
      <p className={`text-lg leading-[25px] font-medium ${own ? 'text-voice' : 'text-listen'}`}>
        {own ? words.youSaid : words.replyingTo}
      </p>
      <p className={`line-clamp-2 leading-[1.28] font-semibold ${size} ${own ? 'text-voice' : ''}`}>
        {target.text}
      </p>
    </>
  );
}

type LeftButtonProps = { conversation: Conversation; typing: boolean };

/** Clears the sentence, then takes that back. With nothing to clear, it brings other answers. */
function LeftButton({ conversation: { state, dispatch }, typing }: LeftButtonProps) {
  const words = useWords();
  const canAskMore = !typing && state.target !== null && state.suggestions.length > 0;
  const [label, type, disabled] = hasAnswer(state)
    ? ([words.clear, 'clear', false] as const)
    : state.cleared
      ? ([words.undo, 'unclear', false] as const)
      : canAskMore
        ? ([words.newWords, 'more', state.wanted] as const)
        : ([words.clear, 'clear', true] as const);
  return (
    <Button
      kind="bare"
      disabled={disabled}
      onMouseDown={keepKeyboard}
      onClick={() => dispatch({ type })}
      className="min-w-0 flex-1 rounded-full px-1 text-xl leading-6 short:text-lg">
      {label}
    </Button>
  );
}

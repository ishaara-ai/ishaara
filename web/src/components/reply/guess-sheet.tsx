import { SayButton } from '@/components/reply/say-button';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import type { Conversation } from '@/hooks/use-conversation';
import type { Suggestion } from '@/lib/server/api';
import { HOLD } from '@/lib/talk/phrases';

const MAX_GUESSES = 3;
const AGAIN: Suggestion = { label: 'Phir se', text: 'Phir se bolo?', tone: 'neutral' };

/** After "Ek minute": whole lines the user may want to say. One tap speaks one. */
export function GuessSheet({ conversation }: { conversation: Conversation }) {
  const { state, dispatch, speakNow } = conversation;
  const { suggestions, wanted, speaking } = state;
  const guesses = [...suggestions.slice(0, MAX_GUESSES), AGAIN];

  return (
    <Sheet
      label="Say something now"
      onFold={() => dispatch({ type: 'fold' })}
      title={
        <p aria-live="polite" className="text-[21px] leading-7 font-medium">
          {speaking ? 'Phone is saying: ' : 'Phone said: '}
          <b className="font-semibold whitespace-nowrap">“{HOLD.label}”</b>
        </p>
      }>
      {wanted &&
        suggestions.length === 0 &&
        // Holds the place of every guess, so none lands under a finger when they arrive.
        Array.from({ length: MAX_GUESSES }, (_, index) => (
          <p
            key={index}
            aria-hidden={index > 0}
            className="flex min-h-17 shrink-0 items-center rounded-[18px] border-2 border-dashed border-reply-text-soft px-4 text-[22px] font-medium text-reply-text-soft">
            {index === 0 && 'Finding things to say…'}
          </p>
        ))}
      {guesses.map(({ text, tone }) => (
        <SayButton
          key={text}
          text={text}
          onClick={() => speakNow({ text, tone }, 'draft')}
          className="min-h-17 py-1.5 leading-[30px]"
        />
      ))}
      <Button
        kind="solid"
        onClick={() => dispatch({ type: 'show', panel: 'typing' })}
        className="min-h-17 shrink-0 rounded-[18px] text-2xl">
        Say something new
      </Button>
    </Sheet>
  );
}

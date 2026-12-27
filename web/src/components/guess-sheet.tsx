import { Button } from '@/components/button';
import { VoiceIcon } from '@/components/icons';
import { Sheet } from '@/components/sheet';
import type { Conversation } from '@/hooks/use-conversation';
import type { Suggestion } from '@/lib/api';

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
          <b className="font-semibold whitespace-nowrap">“Ek minute”</b>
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
        <Button
          key={text}
          kind="field"
          aria-label={`Say now: ${text}`}
          onClick={() => speakNow(text, tone, 'draft')}
          className="flex min-h-17 shrink-0 items-center gap-3.5 rounded-[18px] px-4 py-1.5 text-left text-[23px] leading-[30px]">
          <VoiceIcon />
          {text}
        </Button>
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

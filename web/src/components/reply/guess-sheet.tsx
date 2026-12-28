import { Button } from '@/components/ui/button';
import { WaveIcon } from '@/components/ui/icons';
import { Sheet } from '@/components/ui/sheet';
import type { Conversation } from '@/hooks/use-conversation';
import { useWords } from '@/hooks/use-stored';
import type { Draft } from '@/lib/talk/turn';

const MAX_GUESSES = 3;
const AGAIN: Draft = { text: 'Phir se bolo?', mood: 'neutral', tone: 'neutral', heard: '' };
const GUESS =
  'flex min-h-17 shrink-0 items-center gap-4 rounded-[28px] px-5 py-1.5 text-left text-[22px] leading-[30px] short:min-h-14';

/** After "Ek minute": whole lines the user may want to say. One tap speaks one. */
export function GuessSheet({ conversation }: { conversation: Conversation }) {
  const { state, dispatch, speakNow } = conversation;
  const { suggestions, question, wanted } = state;
  const words = useWords();
  const guesses: Draft[] = [
    ...suggestions
      .slice(0, MAX_GUESSES)
      .map(({ text, tone }) => ({ text, mood: null, tone, heard: question })),
    AGAIN,
  ];

  return (
    <Sheet
      onFold={() => dispatch({ type: 'fold' })}
      title={
        <p aria-live="polite" className="text-[22px] leading-[30px] font-semibold">
          {words.phoneSaid}
        </p>
      }>
      {wanted &&
        suggestions.length === 0 &&
        // Holds the place of every guess, so none lands under a finger when they arrive.
        Array.from({ length: MAX_GUESSES }, (_, index) => (
          <p
            key={index}
            aria-hidden={index > 0}
            className={`${GUESS} animate-pulse bg-surface/40 text-text-1`}>
            {index === 0 && words.finding}
          </p>
        ))}
      {guesses.map((guess) => (
        <Button key={guess.text} kind="plain" onClick={() => speakNow(guess)} className={GUESS}>
          <WaveIcon className="size-7.5 text-voice" />
          {guess.text}
        </Button>
      ))}
      <Button
        kind="main"
        onClick={() => dispatch({ type: 'show', panel: 'reply' })}
        className="min-h-18 shrink-0 rounded-full text-[22px] short:min-h-15">
        {words.saySomething}
      </Button>
    </Sheet>
  );
}

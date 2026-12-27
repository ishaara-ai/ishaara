import { Button } from '@/components/button';
import { KeyboardIcon, VoiceIcon } from '@/components/icons';
import { Sheet } from '@/components/sheet';
import type { Conversation } from '@/hooks/use-conversation';
import { PHRASES } from '@/lib/phrases';
import { hasAnswer, includesAnswer, ownWords } from '@/lib/turn';

/** Builds one sentence from short answers. Nothing is heard until Speak it is tapped. */
export function ReplySheet({ conversation }: { conversation: Conversation }) {
  const { state, joining, dispatch, speak, speakPhrase } = conversation;
  const { target, suggestions, picks, draft, wanted } = state;
  const answered = hasAnswer(state);
  const typed = ownWords(state);
  // No answers came, for example without internet. These clips are saved on the page.
  const stuck = suggestions.length === 0 && !wanted;

  return (
    <Sheet
      label="Your reply"
      onFold={() => dispatch({ type: 'fold' })}
      title={
        <>
          <p className="text-lg leading-6 font-medium text-reply-text-soft">Replying to</p>
          <p className="line-clamp-3 text-[22px] leading-[30px] font-semibold">{target?.text}</p>
        </>
      }>
      <div aria-live="polite" className="shrink-0">
        {draft ? (
          <button
            type="button"
            aria-label={`Change your sentence: ${draft.text}`}
            onClick={() => dispatch({ type: 'show', panel: 'editing' })}
            className="flex min-h-24 w-full cursor-pointer touch-manipulation items-center rounded-[18px] border-3 border-reply-text bg-reply-field px-3.5 py-2.5 text-left text-2xl leading-[33px] font-semibold">
            {draft.text}
          </button>
        ) : (
          <p className="flex min-h-24 items-center justify-center rounded-[18px] border-2 border-dashed border-reply-text-soft px-3.5 text-center text-[22px] leading-7 font-medium text-reply-text-soft">
            {joining
              ? 'Making one sentence…'
              : wanted
                ? 'Finding answers…'
                : stuck
                  ? 'Type your answer, or tap one to say it'
                  : 'Tap to build your sentence'}
          </p>
        )}
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2">
        {suggestions.map((item) => {
          const picked = includesAnswer(picks, item);
          return (
            <Button
              key={item.text}
              kind={picked ? 'solid' : 'field'}
              aria-label={`${item.label}. ${item.text}`}
              aria-pressed={picked}
              onClick={() => dispatch({ type: 'toggle', suggestion: item })}
              className="rounded-[27px] px-2 text-[22px]">
              {item.label}
            </Button>
          );
        })}
        {suggestions.length === 0 &&
          wanted &&
          // Holds the place of the answers, so nothing jumps when they arrive.
          Array.from({ length: 5 }, (_, index) => (
            <span
              key={index}
              aria-hidden
              className="h-13 animate-pulse rounded-[27px] border-2 border-dashed border-reply-text-soft"
            />
          ))}
        {stuck &&
          PHRASES.map((phrase) => (
            <Button
              key={phrase.label}
              kind="field"
              aria-label={`Say ${phrase.label} now`}
              onClick={() => speakPhrase(phrase)}
              className="flex items-center justify-center gap-2 rounded-[27px] px-2 text-[22px]">
              <VoiceIcon className="size-6" />
              {phrase.label}
            </Button>
          ))}
        <Button
          kind={typed ? 'solid' : 'field'}
          onClick={() => dispatch({ type: 'show', panel: 'typing' })}
          className="flex items-center justify-center gap-2 rounded-[27px] px-2 text-[22px]">
          <KeyboardIcon />
          {typed ? 'My words' : 'Type'}
        </Button>
      </div>

      <div className="flex shrink-0 gap-2.5 pt-1">
        {answered ? (
          <Button
            kind="line"
            onClick={() => dispatch({ type: 'clear' })}
            className="min-h-19 flex-3 rounded-[20px] text-[22px]">
            Clear
          </Button>
        ) : (
          <Button
            kind="line"
            disabled={wanted || stuck}
            onClick={() => dispatch({ type: 'more' })}
            className="min-h-19 flex-3 rounded-[20px] text-[22px]">
            More
          </Button>
        )}
        <Button
          kind="voice"
          disabled={!draft}
          onClick={speak}
          className="min-h-19 flex-6 rounded-[20px] text-[30px]">
          Speak it
        </Button>
      </div>
    </Sheet>
  );
}

import { useEffect, useEffectEvent, useRef } from 'react';

import { useWords } from '@/hooks/use-stored';
import type { TurnState } from '@/lib/talk/turn';

type TalkLinesProps = {
  state: TurnState;
  listening: boolean;
  /** Smaller, while something covers the lower part of the screen. */
  calm: boolean;
  onReply: (id: number) => void;
};

// A long line gets a smaller size, so that it fits on the screen with the talk before it.
const NEWEST = [
  { upTo: 38, large: 'text-[42px] leading-[51px] short:text-[34px] short:leading-[42px]', calm: 'text-[26px] leading-[34px]' },
  { upTo: 85, large: 'text-[32px] leading-[41px] short:text-[28px] short:leading-9', calm: 'text-[26px] leading-[34px]' },
  { upTo: Infinity, large: 'text-[26px] leading-[35px]', calm: 'text-[22px] leading-[30px]' },
];

/** The newest line is the largest. Older ones are lighter, but stay easy to read. */
function styleOf(calm: boolean, age: number, { text, own }: { text: string; own?: boolean }) {
  if (age === 0) {
    const size = NEWEST.find(({ upTo }) => text.length <= upTo)!;
    return `${calm ? size.calm : size.large} font-semibold ${own ? 'text-voice' : 'text-text'}`;
  }
  const size =
    age === 1 && !calm && text.length <= 60
      ? 'text-[26px] leading-[35px]'
      : 'text-[22px] leading-[30px]';
  if (own) return `${size} font-medium text-voice`;
  return age === 1 ? `${size} font-medium text-text-1` : `${size} text-text-2`;
}

/** Everything said, newest last. Tapping a line replies to it, or adds to it if it's the user's. */
export function TalkLines({ state, listening, calm, onReply }: TalkLinesProps) {
  const { pending, live, target } = state;
  const words = useWords();
  const box = useRef<HTMLDivElement>(null);
  // False while the user has scrolled up to read something older.
  const following = useRef(true);
  // While it's being answered, that line is shown in the sheet instead.
  const lines = calm ? state.lines.filter((line) => line.id !== target?.id) : state.lines;

  const follow = useEffectEvent(() => {
    const element = box.current;
    if (element && following.current) element.scrollTop = element.scrollHeight;
  });
  useEffect(() => follow(), [lines.length, pending, live, calm]);
  // Also when the sheet opens or the keyboard comes up.
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(() => follow());
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={box}
      onScroll={({ currentTarget: { scrollTop, scrollHeight, clientHeight } }) => {
        following.current = scrollHeight - scrollTop - clientHeight < 40;
      }}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto mask-t-from-[calc(100%-34px)] mask-t-to-100% px-3.5 pt-6 pb-3.5">
      {listening && state.lines.length === 0 && !pending && live.length === 0 && (
        <p className="m-auto text-center text-[26px] leading-9 font-medium text-text-2 short:text-[22px]">
          {words.quiet}
        </p>
      )}
      <div aria-live="polite" className={`mt-auto flex flex-col ${calm ? 'gap-1.5' : 'gap-3'}`}>
        {lines.map((line, index) => {
          const own = line.who === 'user';
          const age = lines.length + live.length - 1 - index;
          return (
            <button
              key={line.id}
              type="button"
              onClick={() => onReply(line.id)}
              className={`shrink-0 touch-manipulation rounded-xl px-2.5 py-0.5 text-left text-pretty active:bg-sheet ${styleOf(calm, age, { text: line.text, own })}`}>
              {own && lines[index - 1]?.who !== 'user' && (
                <span className="block text-lg leading-[25px] font-medium">{words.youSaid}</span>
              )}
              {line.text}
            </button>
          );
        })}
        {/* Lighter, because they still change. Screen readers wait for the final text. */}
        {live.map(({ id, text }, index) => (
          <p
            key={id}
            aria-hidden
            className={`px-2.5 py-0.5 text-pretty ${styleOf(calm, live.length - 1 - index, { text })}`}>
            <span className="opacity-75">{text}</span>
            {index === live.length - 1 && <Cursor />}
          </p>
        ))}
        {pending > live.length && (
          <p aria-hidden className="px-2.5 text-[26px] leading-[35px]">
            <Cursor />
          </p>
        )}
      </div>
    </div>
  );
}

/** Marks where the next words will be. */
function Cursor() {
  return (
    <span className="ml-1.5 inline-block h-[0.8em] w-1 animate-pulse rounded-full bg-listen align-[-0.08em]" />
  );
}

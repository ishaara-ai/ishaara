import { useEffect, useEffectEvent, useRef } from 'react';

import type { TurnState } from '@/lib/talk/turn';

type TalkLinesProps = {
  state: TurnState;
  listening: boolean;
  /** Smaller, while something covers the lower part of the screen. */
  calm: boolean;
  onReply: (id: number) => void;
};

// Newest first. Older lines get smaller and lighter, but stay easy to read.
const LARGE = [
  'text-[42px] leading-[51px] font-semibold text-talk-latest',
  'text-[29px] leading-[38px] font-medium text-talk-older-1',
  'text-[25px] leading-[33px] text-talk-older-2',
  'text-2xl leading-[31px] text-talk-older-3',
];
const CALM = [
  'text-[27px] leading-[35px] font-medium text-talk-older-1',
  'text-2xl leading-[31px] text-talk-older-2',
  'text-2xl leading-[31px] text-talk-older-3',
];

/** A long line has to fit on the screen at once. */
function sizeOf(calm: boolean, age: number, text: string) {
  if (!calm && age === 0 && text.length > 70)
    return 'text-[31px] leading-[41px] font-semibold text-talk-latest';
  const sizes = calm ? CALM : LARGE;
  return sizes[Math.min(age, sizes.length - 1)];
}

/** Everything said, newest last. Tapping a family line starts a reply to it. */
export function TalkLines({ state, listening, calm, onReply }: TalkLinesProps) {
  const { pending, live, target, panel } = state;
  const box = useRef<HTMLDivElement>(null);
  // False while the user has scrolled up to read something older.
  const following = useRef(true);
  // The line being answered is shown in the sheet instead.
  const lines =
    panel === 'closed' ? state.lines : state.lines.filter((line) => line.id !== target?.id);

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
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 pb-3">
      <div aria-live="polite" className="mt-auto flex flex-col gap-2.5">
        {listening && state.lines.length === 0 && !pending && live.length === 0 && (
          <p className="px-2.5 text-[27px] leading-[37px] font-medium text-talk-older-1">
            Talk normally. The words will show here.
          </p>
        )}
        {lines.map((line, index) => {
          // The user knows what they said, so their own line is never the largest.
          const age = lines.length + live.length - 1 - index + (line.who === 'user' ? 1 : 0);
          const size = `text-pretty ${sizeOf(calm, age, line.text)}`;
          return line.who === 'user' ? (
            <p key={line.id} className={`px-2.5 ${size}`}>
              <span className="block text-lg leading-6 font-medium text-talk-older-2">
                You said
              </span>
              {line.text}
            </p>
          ) : (
            <button
              key={line.id}
              type="button"
              onClick={() => onReply(line.id)}
              className={`cursor-pointer touch-manipulation rounded-xl px-2.5 py-0.5 text-left active:bg-talk-raised ${size}`}>
              {line.text}
            </button>
          );
        })}
        {/* Lighter, because they still change. Screen readers wait for the final text. */}
        {live.map(({ id, text }, index) => (
          <p
            key={id}
            aria-hidden
            className={`px-2.5 py-0.5 text-pretty opacity-70 ${sizeOf(calm, live.length - 1 - index, text)}`}>
            {text}
          </p>
        ))}
        {pending > live.length && (
          <p className="px-2.5 text-xl leading-8 font-medium text-talk-older-2">
            Writing it down
            <span aria-hidden className="ml-2 inline-block h-5 w-[3px] animate-pulse bg-talk-latest align-[-3px]" />
          </p>
        )}
      </div>
    </div>
  );
}

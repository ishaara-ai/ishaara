import { useEffect, useRef } from 'react';

import type { TurnState } from '@/lib/turn';

type HeardCardProps = { state: TurnState; listening: boolean };

/** Live captions of what family said, or the user's last reply until they say more. */
export function HeardCard({ state: { heard, pending, history }, listening }: HeardCardProps) {
  const box = useRef<HTMLElement>(null);
  const last = history.at(-1);
  const waiting = pending > 0 ? 'Writing it down…' : listening && !heard ? 'Listening…' : '';
  const label = 'text-[15px] leading-5 font-medium text-ink-soft';

  // Keeps the newest words in view.
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [heard, waiting]);

  return (
    <section
      ref={box}
      className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto py-2 wide:rounded-[14px] wide:border-[1.5px] wide:border-line wide:bg-white wide:p-6">
      <div aria-live="polite">
        {heard ? (
          <>
            <p className={label}>They said</p>
            <p className="mt-1 font-speech text-[26px] leading-10 wide:text-3xl wide:leading-12">
              {heard}
            </p>
          </>
        ) : (
          last && (
            <>
              <p className={label}>You said</p>
              <p className="mt-1 font-speech text-[26px] leading-10 text-ink-soft wide:text-3xl wide:leading-12">
                {last.text}
              </p>
            </>
          )
        )}
      </div>
      {waiting && <p className={label}>{waiting}</p>}
      {!heard && !last && !waiting && (
        <p className={`${label} hidden wide:block`}>What they say will show here.</p>
      )}
    </section>
  );
}

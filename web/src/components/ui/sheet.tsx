import type { ReactNode } from 'react';

import { keepKeyboard } from '@/components/ui/button';
import { ChevronIcon } from '@/components/ui/icons';
import { useWords } from '@/hooks/use-stored';

type SheetProps = { title: ReactNode; onFold: () => void; children: ReactNode };

/** The user's side of the screen. The talk stays in view above it, or beside it when wide. */
export function Sheet({ title, onFold, children }: SheetProps) {
  const words = useWords();
  return (
    <section className="slide-up relative flex max-h-[86%] shrink-0 flex-col gap-2.5 overflow-y-auto rounded-t-[36px] bg-sheet px-4 pt-3.5 pb-[max(1.375rem,env(safe-area-inset-bottom))] wide:m-6 wide:max-h-none wide:w-[440px] wide:self-end wide:rounded-[36px] short:gap-2 short:px-3.5 short:pt-2.5 short:pb-3.5">
      <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 pr-0.5 pl-1.5">
        <div className="min-w-0 flex-1">{title}</div>
        <button
          type="button"
          aria-label={words.foldAway}
          onMouseDown={keepKeyboard}
          onClick={onFold}
          className="press grid size-13 shrink-0 touch-manipulation place-items-center rounded-full bg-surface text-text-1">
          <ChevronIcon />
        </button>
      </div>
      {children}
    </section>
  );
}

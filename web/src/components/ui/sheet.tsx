import type { ReactNode } from 'react';

import { ChevronIcon } from '@/components/ui/icons';

type SheetProps = { label: string; title: ReactNode; onFold: () => void; children: ReactNode };

/** The user's side of the screen. The talk stays in view above it, or beside it when wide. */
export function Sheet({ label, title, onFold, children }: SheetProps) {
  return (
    <section
      aria-label={label}
      className="sheet-in flex max-h-[78%] shrink-0 flex-col gap-2.5 overflow-y-auto rounded-t-[28px] bg-reply-bg px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] text-reply-text wide:m-6 wide:max-h-none wide:w-[440px] wide:self-end wide:rounded-[28px]">
      <div className="flex min-h-15 shrink-0 items-center justify-between gap-2">
        <div className="min-w-0 flex-1">{title}</div>
        <button
          type="button"
          aria-label="Fold this away"
          onClick={onFold}
          className="grid size-13 shrink-0 cursor-pointer touch-manipulation place-items-center">
          <ChevronIcon />
        </button>
      </div>
      {children}
    </section>
  );
}

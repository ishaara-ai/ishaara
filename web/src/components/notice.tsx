import { Tile } from '@/components/tile';
import type { Problem } from '@/lib/turn';

type NoticeProps = { problem: Problem; onRetry: () => void };

/** Says what went wrong, with a button when there's something to do about it. */
export function Notice({ problem: { message, fix }, onRetry }: NoticeProps) {
  return (
    <div role="alert" className="flex shrink-0 items-center gap-4 rounded-[14px] bg-problem p-4">
      <p className="flex-1 text-[17px] leading-snug">{message}</p>
      {fix === 'retry' && (
        <Tile onClick={onRetry} className="px-4">
          Try again
        </Tile>
      )}
    </div>
  );
}

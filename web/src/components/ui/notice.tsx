import { Button } from '@/components/ui/button';
import type { Problem } from '@/lib/talk/turn';

type NoticeProps = { problem: Problem; onRetry: () => void };

/** Says what went wrong, with a button when there's something to do about it. */
export function Notice({ problem: { message, fix }, onRetry }: NoticeProps) {
  return (
    <div
      role="alert"
      className="mx-3.5 mb-3 flex shrink-0 items-center gap-3 rounded-[18px] border-2 border-warning px-4 py-2 text-warning">
      <p className="flex-1 text-lg leading-6 font-medium">{message}</p>
      {fix === 'retry' && (
        <Button kind="light" onClick={onRetry} className="rounded-full px-4 text-lg">
          Try again
        </Button>
      )}
    </div>
  );
}

import { Button } from '@/components/ui/button';
import type { Problem } from '@/lib/talk/turn';

type NoticeProps = { problem: Problem; onRetry: () => void };

/** Says what a tap just did, with a way back. */
export function UndoNotice({ message, onUndo }: { message: string; onUndo: () => void }) {
  return (
    <div
      role="status"
      className="mx-3.5 mb-3 flex shrink-0 items-center gap-3 rounded-[18px] border-2 border-talk-older-3 px-4 py-2 text-talk-older-1">
      <p className="flex-1 text-lg leading-6 font-medium">{message}</p>
      <Button kind="light" onClick={onUndo} className="rounded-full px-5 text-lg">
        Undo
      </Button>
    </div>
  );
}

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

import { ChevronIcon, VoiceIcon } from '@/components/ui/icons';

const BAR =
  'sheet-in mx-3.5 mb-[max(1.125rem,env(safe-area-inset-bottom))] flex shrink-0 items-center gap-3 rounded-3xl bg-reply-bg text-reply-text wide:m-6 wide:w-[440px] wide:self-end';

/** Small on purpose: the user keeps reading the talk while the phone speaks. */
export function SpeakingBar({ text, onStop }: { text: string; onStop: () => void }) {
  return (
    <div role="status" className={`${BAR} min-h-29 py-3 pr-3 pl-4`}>
      <VoiceIcon moving className="size-10" />
      <p className="line-clamp-4 flex-1 text-xl leading-7 font-semibold">{text}</p>
      <button
        type="button"
        onClick={onStop}
        className="size-20 shrink-0 cursor-pointer touch-manipulation rounded-full bg-reply-text text-[21px] font-semibold text-talk-latest active:opacity-75">
        Stop
      </button>
    </div>
  );
}

/** A reply that was folded away. */
export function WaitingBar({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${BAR} min-h-24 cursor-pointer touch-manipulation justify-between px-4.5 py-2.5 text-left`}>
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-7 font-medium text-reply-text-soft">
          Your reply is waiting
        </span>
        <span className="block truncate text-[22px] leading-8 font-semibold">{text}</span>
      </span>
      <ChevronIcon up />
    </button>
  );
}

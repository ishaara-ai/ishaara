import { ChevronIcon, WaveIcon } from '@/components/ui/icons';
import { useWords } from '@/hooks/use-stored';

const BAR =
  'slide-up mx-3.5 mb-[max(1.125rem,env(safe-area-inset-bottom))] flex shrink-0 items-center gap-3 wide:m-6 wide:w-[440px] wide:self-end';

/** Small on purpose: the user keeps reading the talk while the phone speaks. */
export function SpeakingBar({ text, onStop }: { text: string; onStop: () => void }) {
  const words = useWords();
  return (
    <div
      role="status"
      className={`${BAR} min-h-28 rounded-[40px] bg-voice py-3.5 pr-3.5 pl-5 text-ink`}>
      <WaveIcon moving className="size-8.5" />
      <p className="line-clamp-4 min-w-0 flex-1 text-[22px] leading-7 font-semibold">{text}</p>
      <button
        type="button"
        onClick={onStop}
        className="press min-h-20 min-w-20 shrink-0 touch-manipulation rounded-full bg-ink px-3 text-lg font-semibold text-text">
        {words.stop}
      </button>
    </div>
  );
}

/** A reply that was folded away. */
export function WaitingBar({ text, onOpen }: { text: string; onOpen: () => void }) {
  const words = useWords();
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`press ${BAR} min-h-25 touch-manipulation justify-between rounded-[36px] border-[2.5px] border-text px-6 py-3 text-left`}>
      <span className="min-w-0 flex-1 text-lg leading-[26px] font-medium text-text-2">
        {words.replyWaiting}
        <b className="block truncate text-[22px] leading-8 font-semibold text-text">{text}</b>
      </span>
      <ChevronIcon up className="size-7.5 text-text-1" />
    </button>
  );
}

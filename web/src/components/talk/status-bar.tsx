import { useBars } from '@/hooks/use-bars';
import type { Mic } from '@/hooks/use-listen';
import { useWords } from '@/hooks/use-stored';

type StatusBarProps = { mic: Mic; online: boolean; onEnd: () => void };

/** Always shows whether the mic is on. */
export function StatusBar({ mic, online, onEnd }: StatusBarProps) {
  const words = useWords();
  const listening = mic === 'on' && online;
  const paused = mic === 'waiting' || mic === 'on';
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 pt-[max(0.875rem,env(safe-area-inset-top))] pr-4 pl-6 short:pt-2">
      <p
        role="status"
        className={`flex min-h-13 min-w-0 items-center gap-3 text-[22px] leading-7 short:text-xl font-medium ${listening ? 'text-listen' : 'text-text-2'}`}>
        <Level moving={listening} />
        {listening ? words.listening : paused ? words.paused : words.notListening}
      </p>
      <button
        type="button"
        onClick={onEnd}
        className="press min-h-13 min-w-19 shrink-0 touch-manipulation rounded-full bg-surface px-4.5 text-lg font-medium">
        {words.end}
      </button>
    </header>
  );
}

/** Moves with the sound in the room, so the user can see that the mic hears it. */
function Level({ moving }: { moving: boolean }) {
  const heights = useBars().slice(0, 5);
  return (
    <span aria-hidden className="flex h-6 items-center gap-[3px]">
      {heights.map((height, index) => (
        <span
          key={index}
          className="h-full w-1 rounded-full bg-current transition-transform duration-150 ease-linear"
          style={{ transform: `scaleY(${moving ? 0.2 + height * 0.8 : 0.2})` }}
        />
      ))}
    </span>
  );
}

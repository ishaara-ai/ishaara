import { Button } from '@/components/ui/button';
import { useBars } from '@/hooks/use-bars';

type StatusBarProps = { listening: boolean; speaking: boolean; onToggle: () => void };

/** Always shows whether the mic is on. */
export function StatusBar({ listening, speaking, onToggle }: StatusBarProps) {
  const label = speaking
    ? 'Mic is off while the phone speaks'
    : listening
      ? 'Listening'
      : 'Not listening';
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
      <p
        role="status"
        className="flex min-h-13 items-center gap-3 text-[19px] leading-6 font-medium text-talk-older-1">
        {listening && !speaking ? <Level /> : <span className="size-3 rounded-full border-2" />}
        {label}
      </p>
      {!speaking && (
        <Button
          kind={listening ? 'outline' : 'light'}
          aria-label={listening ? 'Stop listening' : 'Start listening'}
          onClick={onToggle}
          className="rounded-full px-5 text-[19px]">
          {listening ? 'Stop' : 'Listen'}
        </Button>
      )}
    </header>
  );
}

/** Moves with the sound in the room, so the user can see that the mic hears it. */
function Level() {
  const heights = useBars().slice(0, 4);
  return (
    <span aria-hidden className="flex h-6 items-center gap-[3px]">
      {heights.map((height, index) => (
        <span
          key={index}
          className="h-full w-1 rounded-full bg-talk-latest transition-transform duration-150 ease-linear"
          style={{ transform: `scaleY(${0.2 + height * 0.8})` }}
        />
      ))}
    </span>
  );
}

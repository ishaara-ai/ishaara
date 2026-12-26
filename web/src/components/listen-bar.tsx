import { Waveform } from '@/components/waveform';

type ListenBarProps = { listening: boolean; speaking: boolean; onClick: () => void };

/** Always shows whether the mic is on. */
export function ListenBar({ listening, speaking, onClick }: ListenBarProps) {
  const label = speaking
    ? 'Mic is off while speaking'
    : listening
      ? 'Listening. Tap to stop'
      : 'Tap to listen';
  return (
    <button
      type="button"
      disabled={speaking}
      onClick={onClick}
      className={`flex min-h-15 shrink-0 touch-manipulation items-center justify-center gap-3 rounded-[14px] border-[1.5px] bg-white px-4 text-[17px] font-medium transition-colors active:not-disabled:opacity-75 not-disabled:cursor-pointer ${
        listening ? 'border-recording text-recording' : 'border-line hover:not-disabled:border-indigo'
      }`}>
      {listening && <Waveform side="left" className="h-7" />}
      <span>{label}</span>
      {listening && <Waveform side="right" className="h-7" />}
    </button>
  );
}

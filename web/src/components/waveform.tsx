import { useBars } from '@/lib/bars';

type WaveformProps = {
  /** The side of the mic it sits on. New sound starts at the mic and moves outwards. */
  side: 'left' | 'right';
  className: string;
};

export function Waveform({ side, className }: WaveformProps) {
  const bars = useBars();
  return (
    <div
      aria-hidden
      className={`flex flex-1 items-center justify-between ${side === 'left' ? 'flex-row-reverse' : ''} ${className}`}>
      {bars.map((height, index) => (
        <span
          key={index}
          className="h-full w-[3px] rounded-full bg-bar transition-transform duration-150 ease-linear"
          style={{ transform: `scaleY(${height})`, opacity: 1 - (index / bars.length) * 0.8 }}
        />
      ))}
    </div>
  );
}

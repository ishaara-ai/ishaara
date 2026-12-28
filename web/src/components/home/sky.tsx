import type { PartOfDay } from '@/lib/profile/profile';

// The logo's line, drawn on as far as a wide screen goes, with the ground under it.
const HORIZON =
  'M-1200 92H-200C-140 84 -54 110 -10 112C34 114 64 92 75 58C69 84 65 112 86 112C112 112 130 84 162 74C194 64 235 62 310 88H1400';
const SCALE = 1.9;

const SUN: Record<PartOfDay, { x: number; y: number; size: number; colour: string }> = {
  morning: { x: 329, y: 143, size: 46, colour: 'var(--color-voice)' },
  afternoon: { x: 234, y: 75, size: 27, colour: 'var(--color-voice)' },
  evening: { x: 112, y: 185, size: 48, colour: 'var(--color-picked)' },
};

/** The logo's line as the horizon. The sun comes up behind it, stands high, then sets. */
export function Sky({ part }: { part: PartOfDay }) {
  const { x, y, size, colour } = SUN[part];
  return (
    <div aria-hidden className="mb-10 flex h-61 min-h-49 items-end justify-center overflow-hidden short:mb-1 short:h-49">
      <svg
        viewBox="0 0 390 244"
        className="h-61 w-97.5 shrink-0 overflow-visible">
        <g className="rise" fill={colour}>
          <circle cx={x} cy={y} r={size * 2.5} opacity="0.09" />
          <circle cx={x} cy={y} r={size * 1.65} opacity="0.15" />
          <circle cx={x} cy={y} r={size} />
        </g>
        <g transform={`translate(${45 * SCALE} 18) scale(${SCALE})`}>
          <path d={`${HORIZON}V400H-1200Z`} className="fill-bg" />
          <path
            d={HORIZON}
            fill="none"
            stroke="var(--color-text)"
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}

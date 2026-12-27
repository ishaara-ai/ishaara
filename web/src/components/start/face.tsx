import type { Voice } from '@/lib/server/api';

const SKIN = '#c98b62';
const INK = '#171214';

/** A plain, friendly head: long hair and a bindi, or short hair and a moustache. */
export function Face({ of }: { of: Voice }) {
  const female = of === 'female';
  return (
    <svg
      viewBox="0 0 112 112"
      aria-hidden
      className={`size-28 rounded-full short:size-17 ${female ? 'bg-voice' : 'bg-listen'}`}>
      {female && (
        <path
          d="M26 54C22 22 40 10 56 10s34 12 30 44c-1 14 4 26 8 34H18c4-8 9-20 8-34z"
          fill={INK}
        />
      )}
      <path
        d="M14 116c2-24 18-34 42-34s40 10 42 34z"
        fill={female ? '#d8407f' : '#fff7ee'}
      />
      <path d="M48 70h16v16H48z" fill={SKIN} />
      <path d="M33 48c0-15 10-22 23-22s23 7 23 22c0 17-10 29-23 29S33 65 33 48z" fill={SKIN} />
      {female ? (
        <>
          <path
            d="M33 50c4-14 14-20 23-22 9 2 19 8 23 22 1-20-9-31-23-31S32 30 33 50z"
            fill={INK}
          />
          <circle cx="56" cy="40" r="2.6" fill="#e2562b" />
        </>
      ) : (
        <>
          <path
            d="M32 46c-4-20 8-32 24-32s28 12 24 32c-3-8-7-12-10-13-9 3-21 3-28 0-3 1-7 5-10 13z"
            fill={INK}
          />
          <path
            d="M45 60c4-4 8-4 11-1 3-3 7-3 11 1-4 3-8 3-11 1-3 2-7 2-11-1z"
            fill={INK}
          />
        </>
      )}
      <circle cx="47" cy="50" r="2.5" fill={INK} />
      <circle cx="65" cy="50" r="2.5" fill={INK} />
      <path
        d={`M49 ${female ? 62 : 66}c4 4 10 4 14 0`}
        stroke={INK}
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

import type { Voice } from '@/lib/server/api';

export type Phrase = {
  label: string;
  /** Shown while it plays. */
  text: Record<Voice, string>;
  /** The clip's name in `public/phrases`, without the voice. */
  clip: string;
  /** False for lines that only hold the user's place. */
  answers: boolean;
};

/** One-tap lines served with the page, so they play at once. */
export const PHRASES: Phrase[] = [
  { label: 'Haan', text: { male: 'Haan', female: 'Haan' }, clip: 'haan', answers: true },
  { label: 'Nahi', text: { male: 'Nahi', female: 'Nahi' }, clip: 'nahi', answers: true },
  {
    label: 'Ek minute',
    text: { male: 'Ek minute, bol raha hoon', female: 'Ek minute, bol rahi hoon' },
    clip: 'ek-minute',
    answers: false,
  },
];

/** Asks everyone to wait, and keeps the user's place in the talk. */
export const HOLD = PHRASES.find((phrase) => !phrase.answers)!;

export function phraseUrl({ clip }: Phrase, voice: Voice) {
  return `/phrases/${clip}-${voice}.mp3`;
}

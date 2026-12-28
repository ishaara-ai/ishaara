import type { Language } from '@/lib/profile/words';
import type { Suggestion, Voice } from '@/lib/server/api';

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

function opener([label, text]: [label: string, text: string]): Suggestion {
  return { label, text, tone: 'neutral' };
}

/** Ways to start a topic, when there is nothing to answer. */
const OPENERS = (
  [
    ['Ek baat', 'Ek baat bolun?'],
    ['Ek sawaal', 'Kuch poochna hai.'],
    ['Paani', 'Thoda paani milega?'],
    ['Idhar aao', 'Zara idhar aao.'],
    ['Sab theek?', 'Sab theek hai?'],
    ['Aaram', 'Thoda aaram karna hai.'],
  ] as [string, string][]
).map(opener);

const HINDI_OPENERS = (
  [
    ['एक बात', 'एक बात बोलूँ?'],
    ['एक सवाल', 'कुछ पूछना है।'],
    ['पानी', 'थोड़ा पानी मिलेगा?'],
    ['इधर आओ', 'ज़रा इधर आओ।'],
    ['सब ठीक?', 'सब ठीक है?'],
    ['आराम', 'थोड़ा आराम करना है।'],
  ] as [string, string][]
).map(opener);

/** Always Hindi, since that's what the voice speaks for now. Hindi users get Hindi letters. */
export function openersIn(language: Language) {
  return language === 'hi' ? HINDI_OPENERS : OPENERS;
}

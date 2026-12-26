import type { AudioSource } from 'expo-audio';

import type { Voice } from '@/lib/api';

export type Phrase = {
  label: string;
  /** Shown while it plays. */
  text: Record<Voice, string>;
  audio: Record<Voice, AudioSource>;
  /** False for lines that only hold the user's place. */
  answers: boolean;
};

/** One-tap lines saved in the app, so they play at once and without internet. */
export const PHRASES: Phrase[] = [
  {
    label: 'Haan',
    text: { male: 'Haan', female: 'Haan' },
    audio: {
      male: require('@/assets/phrases/haan-male.mp3'),
      female: require('@/assets/phrases/haan-female.mp3'),
    },
    answers: true,
  },
  {
    label: 'Nahi',
    text: { male: 'Nahi', female: 'Nahi' },
    audio: {
      male: require('@/assets/phrases/nahi-male.mp3'),
      female: require('@/assets/phrases/nahi-female.mp3'),
    },
    answers: true,
  },
  {
    label: 'Ek minute',
    text: { male: 'Ek minute, bol raha hoon', female: 'Ek minute, bol rahi hoon' },
    audio: {
      male: require('@/assets/phrases/ek-minute-male.mp3'),
      female: require('@/assets/phrases/ek-minute-female.mp3'),
    },
    answers: false,
  },
];

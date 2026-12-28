import type { Voice } from '@/lib/server/api';
import type { Language } from '@/lib/profile/words';

export type Gender = 'female' | 'male' | 'other';

/** What the user told us. It stays in this browser, and nothing of it is an account. */
export type Profile = {
  language: Language;
  name: string;
  /** Null until they choose. */
  gender: Gender | null;
  /** Sets the spoken voice and the grammar of replies. Null until they choose. */
  voice: Voice | null;
  /** True once every question is answered. */
  done: boolean;
};

export const NEW_PROFILE: Profile = {
  language: 'en',
  name: '',
  gender: null,
  voice: null,
  done: false,
};

/** How long the user has been in conversation on one day. */
export type TalkTime = { day: string; seconds: number };

export type PartOfDay = 'morning' | 'afternoon' | 'evening';

/** There is no "good night", since that would say goodbye. */
export function partOfDay(now: Date): PartOfDay {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  return hour >= 12 && hour < 17 ? 'afternoon' : 'evening';
}

/** The date where the user is. `toISOString` would change days at the wrong hour. */
function dayOf(now: Date) {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

/** Adds time to today's total. Another day starts from zero. */
export function addTime(time: TalkTime | null, seconds: number, now: Date): TalkTime {
  const day = dayOf(now);
  return { day, seconds: (time?.day === day ? time.seconds : 0) + seconds };
}

/** Whole minutes today, and at least 1 after any talk. */
export function minutesOn(time: TalkTime | null, now: Date) {
  if (time?.day !== dayOf(now) || time.seconds <= 0) return 0;
  return Math.max(1, Math.round(time.seconds / 60));
}

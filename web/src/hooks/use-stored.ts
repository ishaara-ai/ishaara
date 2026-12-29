import { useSyncExternalStore } from 'react';

import type { Voice } from '@/lib/server/api';
import { addTime, NEW_PROFILE, type Profile, type TalkTime } from '@/lib/profile/profile';
import { offeredOr, wordsIn } from '@/lib/profile/words';

/** One value kept in this browser. Without storage, it lasts until the page is closed. */
class Stored<T> {
  private readonly key: string;
  private readonly initial: T;
  private readonly tidy: (value: T) => T;
  private value: T | undefined;
  private readonly listeners = new Set<() => void>();

  constructor(key: string, initial: T, tidy = (value: T) => value) {
    this.key = key;
    this.initial = initial;
    this.tidy = tidy;
  }

  /** The same object until it changes, as React expects. */
  get = (): T => (this.value ??= this.load());

  set(value: T) {
    this.value = value;
    try {
      localStorage.setItem(this.key, JSON.stringify(value));
    } catch {
      // Storage is full or turned off.
    }
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private load(): T {
    try {
      const saved = localStorage.getItem(this.key);
      return saved ? this.tidy({ ...this.initial, ...JSON.parse(saved) }) : this.initial;
    } catch {
      return this.initial;
    }
  }
}

const profile = new Stored<Profile>('ishaara.profile', NEW_PROFILE, (saved) => ({
  ...saved,
  language: offeredOr(saved.language, NEW_PROFILE.language),
}));
const talkTime = new Stored<TalkTime>('ishaara.talk-time', { day: '', seconds: 0 });

export function saveProfile(changes: Partial<Profile>) {
  profile.set({ ...profile.get(), ...changes });
}

/** Null until the page has loaded, since the server can't know what this browser has stored. */
export function useProfile(): Profile | null {
  return useSyncExternalStore(profile.subscribe, profile.get, () => null);
}

export function useVoice(): Voice {
  return useProfile()?.voice ?? 'male';
}

/** The app's own words, in the language the user chose. */
export function useWords() {
  return wordsIn(useProfile()?.language ?? NEW_PROFILE.language);
}

export function saveTalkTime(seconds: number) {
  const now = new Date();
  talkTime.set(addTime(talkTime.get(), seconds, now));
}

export function useTalkTime(): TalkTime | null {
  return useSyncExternalStore(talkTime.subscribe, talkTime.get, () => null);
}

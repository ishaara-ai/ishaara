import { Asset } from 'expo-asset';
import type { AudioSource } from 'expo-audio';
import { useEffect } from 'react';

import { VOICE } from '@/lib/api';
import { PHRASES } from '@/lib/phrases';
import { toWav } from '@/lib/wav';

// Safari only lets a player start by itself after a tap has started it once. expo-audio makes a
// new player for every clip, so this keeps one for the whole visit.
let audio: HTMLAudioElement | null = null;
let primed = false;

/** Saved lines, kept in memory so they play at once and without internet. */
const saved = new Map<string, string>();

function uriOf(source: AudioSource): string {
  if (typeof source === 'number') return Asset.fromModule(source).uri;
  if (typeof source === 'string') return source;
  return source?.uri ?? '';
}

async function save(uri: string) {
  if (saved.has(uri)) return;
  const response = await fetch(uri);
  if (response.ok) saved.set(uri, URL.createObjectURL(await response.blob()));
}

function prime() {
  audio ??= new Audio();
  if (primed) return;
  primed = true;
  const silence = new Blob([toWav(new Int16Array(800), 16000) as Uint8Array<ArrayBuffer>], {
    type: 'audio/wav',
  });
  audio.src = URL.createObjectURL(silence);
  // The real clip often replaces this before it ends, which counts as an error.
  audio.play().catch(() => {});
}

function start(source: AudioSource, onEnd: (error?: Error) => void) {
  const player = (audio ??= new Audio());
  const uri = uriOf(source);
  let stopped = false;
  const fail = () => {
    if (!stopped) onEnd(new Error("Couldn't play the voice. Please tap again."));
  };
  player.onended = () => onEnd();
  player.onerror = fail;
  player.src = saved.get(uri) ?? uri;
  player.play().catch(fail);
  return () => {
    stopped = true;
    player.onended = null;
    player.onerror = null;
    player.pause();
  };
}

/** The browser version. See `use-player.ts`. */
export function usePlayer() {
  useEffect(() => {
    // If one can't be saved now, it's fetched when tapped.
    for (const { audio: clips } of PHRASES) save(uriOf(clips[VOICE])).catch(() => {});
  }, []);

  return { prime, start };
}

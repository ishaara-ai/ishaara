import { toWav } from '@/lib/audio/wav';

// Safari only lets a player start by itself after a tap has started it once, so one player is
// kept for the whole visit.
let audio: HTMLAudioElement | null = null;
let primed = false;

/** Clips kept in memory, by their address. */
const kept = new Map<string, string>();

/** Downloads a clip now, so it plays at once later, even without internet. */
export async function keep(url: string) {
  if (kept.has(url)) return;
  const response = await fetch(url);
  if (response.ok) kept.set(url, URL.createObjectURL(await response.blob()));
}

/** Call during the tap, when the clip isn't ready yet. */
export function prime() {
  audio ??= new Audio();
  if (primed) return;
  primed = true;
  audio.src = URL.createObjectURL(toWav(new Int16Array(800), 16000));
  // The real clip often replaces this before it ends, which counts as an error.
  audio.play().catch(() => {});
}

/** Plays one clip. `onEnd` is called when it finishes or fails. Returns a function that stops it. */
export function start(url: string, onEnd: (error?: Error) => void) {
  const player = (audio ??= new Audio());
  let over = false;
  const fail = () => {
    if (!over) onEnd(new Error("Couldn't play the voice. Please tap again."));
  };
  player.onended = () => onEnd();
  player.onerror = fail;
  player.src = kept.get(url) ?? url;
  player.play().catch(fail);
  return () => {
    over = true;
    player.onended = null;
    player.onerror = null;
    player.pause();
  };
}

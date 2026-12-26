import { toWav } from '@/lib/wav';

// Safari only lets a player start by itself after a tap has started it once, so one player is
// kept for the whole visit.
let audio: HTMLAudioElement | null = null;
let primed = false;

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
  player.src = url;
  player.play().catch(fail);
  return () => {
    over = true;
    player.onended = null;
    player.onerror = null;
    player.pause();
  };
}

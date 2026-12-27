import type { Samples } from '@/lib/audio/pcm';

/** Mic buffers arrive about every 100 ms, so all lengths below are counted in ms. */
const PAUSE_MS = 800;
// Kept from before the first loud buffer, so a soft first sound isn't cut off.
const LEAD_IN_MS = 300;
// Left after the last word, so its ending isn't cut off. Once this much quiet has passed, the
// phrase has all the audio it will have if nothing more is said.
const TAIL_MS = 300;
// Shorter sounds are taps and bumps. "Haan" is longer.
const MIN_SPEECH_MS = 200;
// Saaras takes 30 seconds at most.
const MAX_PHRASE_MS = 25_000;

// Speech must be this much louder than the room, and louder than QUIET_DB in a silent room.
const ABOVE_ROOM_DB = 9;
const QUIET_DB = -54;
const ROOM_WINDOW_MS = 3000;

type Chunk = { samples: Int16Array; ms: number };

/** Loudness of a buffer in decibels. 0 is the loudest possible. */
export function loudness(samples: Int16Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  const rms = Math.sqrt(sum / Math.max(1, samples.length)) / 32768;
  return 20 * Math.log10(Math.max(rms, 1e-6));
}

function join(chunks: Chunk[]): Samples {
  const joined = new Int16Array(chunks.reduce((total, chunk) => total + chunk.samples.length, 0));
  let offset = 0;
  for (const { samples } of chunks) {
    joined.set(samples, offset);
    offset += samples.length;
  }
  return joined;
}

/** Cuts live audio into phrases at each pause. */
export class PauseDetector {
  private chunks: Chunk[] = [];
  private speechMs = 0;
  private silenceMs = 0;
  private room: { db: number; ms: number }[] = [];

  constructor() {
    this.reset();
  }

  /** Call before listening starts. */
  reset() {
    this.clear();
    // Assume a quiet room at first, so someone already talking isn't mistaken for noise.
    this.room = [{ db: QUIET_DB - ABOVE_ROOM_DB, ms: ROOM_WINDOW_MS }];
  }

  /** Whether a phrase has started. It may still turn out to be a tap or a bump. */
  get talking() {
    return this.speechMs > 0;
  }

  /** Whether the phrase may be over. `soFar` is then exactly what it will be if it is. */
  get quiet() {
    return this.speechMs >= MIN_SPEECH_MS && this.silenceMs >= TAIL_MS;
  }

  /** The phrase up to now, with its lead-in. */
  soFar() {
    return join(this.chunks);
  }

  /** Adds a buffer, with its loudness if already known. Returns the finished phrase if it ended with a pause. */
  push(samples: Int16Array, sampleRate: number, db = loudness(samples)): Samples | null {
    const ms = (samples.length / sampleRate) * 1000;
    const loud = db > this.threshold();
    this.trackRoom(db, ms);
    this.chunks.push({ samples, ms });

    if (loud) {
      this.speechMs += ms;
      this.silenceMs = 0;
    } else {
      this.silenceMs += ms;
    }

    if (this.speechMs === 0) {
      while (this.length() - this.chunks[0].ms >= LEAD_IN_MS) this.chunks.shift();
      return null;
    }
    if (this.silenceMs >= PAUSE_MS || this.length() >= MAX_PHRASE_MS) return this.flush();
    return null;
  }

  /** Ends the current phrase now. Returns null if nothing was said. */
  flush(): Samples | null {
    const { chunks, speechMs } = this;
    let extra = this.silenceMs - TAIL_MS;
    while (chunks.length > 0 && extra >= chunks[chunks.length - 1].ms) {
      extra -= chunks.pop()!.ms;
    }
    this.clear();
    return speechMs < MIN_SPEECH_MS ? null : join(chunks);
  }

  private clear() {
    this.chunks = [];
    this.speechMs = 0;
    this.silenceMs = 0;
  }

  private length() {
    return this.chunks.reduce((total, chunk) => total + chunk.ms, 0);
  }

  // The quietest recent moment is the room itself, since people pause between words.
  private threshold() {
    const quietest = Math.min(...this.room.map((entry) => entry.db));
    return Math.max(QUIET_DB, quietest + ABOVE_ROOM_DB);
  }

  private trackRoom(db: number, ms: number) {
    this.room.push({ db, ms });
    let total = this.room.reduce((sum, entry) => sum + entry.ms, 0);
    while (total - this.room[0].ms >= ROOM_WINDOW_MS) total -= this.room.shift()!.ms;
  }
}

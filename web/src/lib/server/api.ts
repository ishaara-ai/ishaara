import type { Samples } from '@/lib/audio/pcm';
import { toWav } from '@/lib/audio/wav';

// `next.config.ts` passes this on to the server.
const API_URL = '/api';

export type Voice = 'male' | 'female';
export type Model = 'pro' | 'flash';
export type Tone = 'neutral' | 'warm' | 'joking' | 'tired' | 'annoyed';
export type Line = { who: 'family' | 'user'; text: string };
export type Suggestion = { label: string; text: string; tone: Tone };

/** Sets the spoken voice and the grammar of replies. Fixed until voice setup is built. */
export const VOICE: Voice = 'male';

// What the server accepts.
const MAX_LINE = 2000;
const MAX_AVOID = 30;
/** The longest line it will speak. */
export const MAX_SPOKEN = 400;

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const MESSAGES: Record<string, string> = {
  no_speech: "Didn't catch that. Please ask them to say it again.",
  too_long: 'That was too long. Please try something shorter.',
  nothing_new: 'No new answers. Try again or type your own.',
  rate_limited: 'Too many requests. Please wait a moment.',
  upstream_failed: 'Something went wrong. Please try again.',
};

/** What to tell the user about something that failed. */
export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : MESSAGES.upstream_failed;
}

// The connection closes when it isn't used for a while, and opening one can take half a second.
const STAYS_OPEN_MS = 20_000;
let usedAt = -Infinity;

type PostInit = { body: BodyInit; headers?: Record<string, string>; signal?: AbortSignal };

async function post(path: string, init: PostInit) {
  usedAt = Date.now();
  const response = await fetch(`${API_URL}${path}`, { method: 'POST', ...init }).catch(() => {
    throw new ApiError('offline', "Can't reach the server. Check your internet.");
  });
  if (!response.ok) {
    const code = await response
      .json()
      .then((body) => body?.error)
      .catch(() => undefined);
    throw new ApiError(code ?? 'upstream_failed', MESSAGES[code] ?? MESSAGES.upstream_failed);
  }
  return response;
}

function postJson(path: string, body: object, signal?: AbortSignal) {
  return post(path, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

function turn(heard: string, history: Line[]) {
  const recent = history.map((line) => ({ ...line, text: line.text.slice(-MAX_LINE) }));
  return { heard: heard.slice(-MAX_LINE), history: recent, voice: VOICE };
}

/** Gets 4 to 6 answers that fit what was just said, or 3 to 5 that differ from the ones in `avoid`. */
export async function suggest(
  heard: string,
  history: Line[],
  avoid: Suggestion[],
  signal: AbortSignal
): Promise<Suggestion[]> {
  const body = { ...turn(heard, history), avoid: avoid.slice(-MAX_AVOID) };
  const response = await postJson('/suggest', body, signal);
  return (await response.json()).suggestions;
}

/** Joins several picked answers into one sentence. */
export async function compose(
  heard: string,
  history: Line[],
  picks: string[],
  signal: AbortSignal
): Promise<string> {
  const response = await postJson('/compose', { ...turn(heard, history), picks }, signal);
  return (await response.json()).text;
}

/** Wakes the server and opens the connection early, so the next request is faster. */
export function wakeServer() {
  if (Date.now() - usedAt < STAYS_OPEN_MS) return;
  usedAt = Date.now();
  // Reading the body frees the connection for reuse. A failure here doesn't matter.
  fetch(`${API_URL}/health`)
    .then((response) => response.text())
    .catch(() => {});
}

/** Fetches a spoken line, kept in memory. */
export async function fetchSpeech(
  text: string,
  tone: Tone,
  model: Model,
  signal?: AbortSignal
): Promise<Blob> {
  const mood = tone === 'neutral' ? null : tone;
  const response = await postJson('/speak', { text, mood, voice: VOICE, model }, signal);
  return response.blob();
}

// Later phrases wait for earlier ones, so a stuck upload must not hold up the talk.
const STUCK_MS = 5000;

/** Turns one recorded phrase into text. Tries twice, since a lost phrase can't be said again. */
export async function transcribe(
  samples: Samples,
  sampleRate: number,
  signal: AbortSignal
): Promise<string> {
  const clip = toWav(samples, sampleRate);
  // Long phrases take longer to send on a slow connection.
  const limit = STUCK_MS + (samples.length / sampleRate) * 500;
  try {
    return await transcribeOnce(clip, limit, signal);
  } catch (error) {
    const code = error instanceof ApiError ? error.code : 'offline';
    if (signal.aborted || (code !== 'offline' && code !== 'upstream_failed')) throw error;
    return transcribeOnce(clip, limit, signal);
  }
}

async function transcribeOnce(clip: Blob, limit: number, signal: AbortSignal): Promise<string> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, limit);
  signal.addEventListener('abort', stop);
  try {
    const form = new FormData();
    form.append('audio', clip, 'phrase.wav');
    const response = await post('/transcribe', { body: form, signal: controller.signal });
    return (await response.json()).heard;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

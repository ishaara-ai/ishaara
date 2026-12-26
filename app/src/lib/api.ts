import { fetch } from 'expo/fetch';

import { saveAudio, type SavedAudio } from '@/lib/saved-audio';
import { toWav } from '@/lib/wav';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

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
  rate_limited: 'Too many requests. Please wait a moment.',
  upstream_failed: 'Something went wrong. Please try again.',
};

type PostInit = { body: BodyInit; headers?: Record<string, string>; signal?: AbortSignal };

async function post(path: string, init: PostInit) {
  if (!API_URL) throw new Error('EXPO_PUBLIC_API_URL is not set.');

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

/** Gets 4 to 6 answers that fit what was just said. */
export async function suggest(
  heard: string,
  history: Line[],
  avoid: string[],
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
  if (!API_URL) return;
  // Reading the body frees the connection for reuse. A failure here doesn't matter.
  fetch(`${API_URL}/health`)
    .then((response) => response.text())
    .catch(() => {});
}

/** Fetches a spoken line and saves it. The caller deletes it. */
export async function fetchSpeech(
  text: string,
  tone: Tone,
  model: Model,
  signal?: AbortSignal
): Promise<SavedAudio> {
  const mood = tone === 'neutral' ? null : tone;
  const response = await postJson('/speak', { text, mood, voice: VOICE, model }, signal);
  return saveAudio(`${model}.mp3`, new Uint8Array(await response.arrayBuffer()));
}

/** Turns one recorded phrase into text. The recording is deleted either way. */
export async function transcribe(samples: Int16Array, sampleRate: number): Promise<string> {
  const recording = await saveAudio('phrase.wav', toWav(samples, sampleRate));
  try {
    const form = new FormData();
    form.append('audio', recording.body);
    const response = await post('/transcribe', { body: form });
    return (await response.json()).heard;
  } finally {
    recording.delete();
  }
}

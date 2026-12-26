import { fetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export type Model = 'pro' | 'flash';

const MESSAGES: Record<string, string> = {
  no_speech: "Didn't catch that. Please record again.",
  too_long: 'That was too long. Please try something shorter.',
  rate_limited: 'Too many requests. Please wait a moment.',
  upstream_failed: 'Something went wrong. Please try again.',
};

async function post(path: string, init: { body: BodyInit; headers?: Record<string, string> }) {
  if (!API_URL) throw new Error('EXPO_PUBLIC_API_URL is not set.');

  const response = await fetch(`${API_URL}${path}`, { method: 'POST', ...init }).catch(() => {
    throw new Error("Can't reach the server. Check your internet.");
  });
  if (!response.ok) {
    const code = await response
      .json()
      .then((body) => body?.error)
      .catch(() => undefined);
    throw new Error(MESSAGES[code] ?? MESSAGES.upstream_failed);
  }
  return response;
}

/** Fetches a spoken line and saves it on the phone. The caller deletes the file. */
export async function fetchSpeech(text: string, model: Model): Promise<File> {
  const response = await post('/speak', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, mood: 'warm', voice: 'male', model }),
  });
  const clip = new File(Paths.cache, `speech-${Date.now()}.mp3`);
  await clip.write(new Uint8Array(await response.arrayBuffer()));
  return clip;
}

/** Sends a recording to be turned into text, then deletes it from the phone. */
export async function transcribe(uri: string): Promise<string> {
  const recording = new File(uri);
  try {
    const form = new FormData();
    form.append('audio', recording);
    const response = await post('/transcribe', { body: form });
    return (await response.json()).heard;
  } finally {
    recording.delete();
  }
}

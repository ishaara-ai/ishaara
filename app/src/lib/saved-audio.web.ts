import type { SavedAudio } from './saved-audio';

export type { SavedAudio };

/** Browsers have no cache folder to write to, so the audio stays in memory. */
export async function saveAudio(name: string, data: Uint8Array): Promise<SavedAudio> {
  const type = name.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg';
  const body = new File([data as Uint8Array<ArrayBuffer>], name, { type });
  const uri = URL.createObjectURL(body);
  return { uri, body, delete: () => URL.revokeObjectURL(uri) };
}

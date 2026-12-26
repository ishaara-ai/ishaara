import { File, Paths } from 'expo-file-system';

/** Audio kept only as long as it's needed. Whoever asked for it deletes it. */
export type SavedAudio = { uri: string; body: Blob; delete: () => void };

let saved = 0;

export async function saveAudio(name: string, data: Uint8Array): Promise<SavedAudio> {
  saved += 1;
  const file = new File(Paths.cache, `${Date.now()}-${saved}-${name}`);
  await file.write(data);
  return { uri: file.uri, body: file, delete: () => file.delete() };
}

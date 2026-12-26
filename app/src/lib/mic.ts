import { AudioModule } from 'expo-audio';

import type { Problem } from '@/lib/turn';

export { useAudioStream as useMicStream } from 'expo-audio';

/** Asks for the mic if needed. Resolves with a problem if the answer is no. */
export async function askForMic(): Promise<Problem | null> {
  let permission = await AudioModule.getRecordingPermissionsAsync();
  if (!permission.granted) permission = await AudioModule.requestRecordingPermissionsAsync();
  if (permission.granted) return null;
  return {
    message: 'Ishaara needs the mic to hear what people say.',
    fix: permission.canAskAgain ? undefined : 'settings',
  };
}

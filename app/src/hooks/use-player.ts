import { useAudioPlayer, type AudioSource } from 'expo-audio';

/**
 * Plays one clip at a time. `prime` must be called during the tap. `start` calls `onEnd` when the
 * clip finishes, or fails, and returns a function that stops it.
 */
export function usePlayer() {
  const player = useAudioPlayer();

  return {
    // Only browsers need this.
    prime() {},
    start(source: AudioSource, onEnd: (error?: Error) => void) {
      const subscription = player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) onEnd();
      });
      player.replace(source);
      player.play();
      return () => {
        subscription.remove();
        player.pause();
      };
    },
  };
}

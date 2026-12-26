import {
  AudioModule,
  RecordingPresets,
  useAudioRecorder,
  type AudioRecorder,
  type RecordingOptions,
  type RecordingStatus,
} from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { transcribe } from '@/lib/api';

// Saaras takes 30 seconds at most.
export const MAX_SECONDS = 28;

const SPEECH: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  // Speech doesn't need stereo, and a smaller file uploads faster.
  numberOfChannels: 1,
  bitRate: 64000,
  // The waveform needs the mic level.
  isMeteringEnabled: true,
};

const MIC_FAILED = "Recording didn't work. Please try again.";

export type ListenState =
  | { status: 'idle' | 'recording' | 'thinking' }
  | { status: 'heard'; text: string }
  | { status: 'failed'; message: string; needsSettings?: boolean };

export type Listen = {
  state: ListenState;
  recorder: AudioRecorder;
  start: () => Promise<void>;
  stop: () => Promise<void>;
};

/** Records one clip after a tap and turns it into text. */
export function useListen(): Listen {
  const [state, setState] = useState<ListenState>({ status: 'idle' });
  // True from the tap until the clip is finished. State updates too late to stop a double tap.
  const active = useRef(false);
  const recorder = useAudioRecorder(SPEECH, onRecordingStatus);
  const recording = state.status === 'recording';

  // Without this, expo-audio turns the mic back on by itself when the app reopens.
  useEffect(() => {
    if (!recording) return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') recorder.stop().catch(() => {});
    });
    return () => subscription.remove();
  }, [recording, recorder]);

  async function start() {
    if (active.current) return;
    active.current = true;
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        active.current = false;
        setState({
          status: 'failed',
          message: 'Ishaara needs the mic to hear what people say.',
          needsSettings: !permission.canAskAgain,
        });
        return;
      }
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_SECONDS });
      setState({ status: 'recording' });
    } catch {
      active.current = false;
      // Resets a recorder that was prepared but never started, so the next tap can work.
      recorder.stop().catch(() => {});
      setState({ status: 'failed', message: "Couldn't start the mic. Please try again." });
    }
  }

  async function stop() {
    setState({ status: 'thinking' });
    try {
      await recorder.stop();
    } catch {
      active.current = false;
      setState({ status: 'failed', message: MIC_FAILED });
    }
  }

  // Fires for a tap on stop, the time limit and leaving the app. The recorder keeps the
  // function from the first render, so don't read state here.
  async function onRecordingStatus({ isFinished, hasError, url }: RecordingStatus) {
    if (!active.current || !(isFinished || hasError)) return;
    active.current = false;
    if (hasError || !url) {
      setState({ status: 'failed', message: MIC_FAILED });
      return;
    }
    setState({ status: 'thinking' });
    try {
      setState({ status: 'heard', text: await transcribe(url) });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong.';
      setState({ status: 'failed', message });
    }
  }

  return { state, recorder, start, stop };
}

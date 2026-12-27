import { toPcm16 } from '@/lib/pcm';
import type { Problem } from '@/lib/turn';

// Hands over audio every 100 ms.
const WORKLET = `
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(Math.round(sampleRate / 10));
    this.filled = 0;
  }
  process([[input]]) {
    if (!input) return true;
    for (const sample of input) {
      this.buffer[this.filled++] = sample;
      if (this.filled === this.buffer.length) {
        this.port.postMessage(this.buffer.slice());
        this.filled = 0;
      }
    }
    return true;
  }
});`;

let context: AudioContext | null = null;
let worklet: Promise<void> | null = null;
let media: MediaStream | null = null;
let nodes: AudioNode[] = [];

/** The rate of the samples handed over, which is what Saaras works best with. */
export const SAMPLE_RATE = 16000;

function closeMedia() {
  media?.getTracks().forEach((track) => track.stop());
  media = null;
}

export function closeMic() {
  nodes.forEach((node) => node.disconnect());
  nodes = [];
  closeMedia();
  // A running context can keep a phone in its quieter "call" sound mode.
  context?.suspend().catch(() => {});
}

function loadWorklet(audio: AudioContext) {
  worklet ??= (async () => {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    try {
      await audio.audioWorklet.addModule(url);
    } catch (error) {
      worklet = null;
      throw error;
    } finally {
      URL.revokeObjectURL(url);
    }
  })();
  return worklet;
}

/** Opening the mic is how a browser asks. Resolves with a problem if the answer is no. */
export async function askForMic(): Promise<Problem | null> {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
    return { message: "This browser can't use the mic. Please open Ishaara in Chrome or Safari." };
  }
  // Safari only allows this during the tap, so it comes before anything slow.
  context ??= new AudioContext();
  context.resume().catch(() => {});
  try {
    closeMedia();
    media = await navigator.mediaDevices.getUserMedia({
      // Echo cancelling makes phones play quietly, and the mic is off while we speak anyway.
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true },
    });
    return null;
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotFoundError') return { message: "Couldn't find a mic on this device." };
    if (name !== 'NotAllowedError') throw error;
    return {
      message:
        'Ishaara needs the mic to hear what people say. Allow the microphone for this site in your browser settings, then tap the mic again.',
    };
  }
}

/** Starts handing over audio. Call `askForMic` first. */
export async function startMic(onSamples: (samples: Int16Array<ArrayBuffer>) => void) {
  const audio = context;
  const source = media;
  if (!audio || !source) throw new Error('The mic is not open.');
  await loadWorklet(audio);
  // Stopped, or opened again, while that was loading.
  if (media !== source) return;
  audio.resume().catch(() => {});
  const input = audio.createMediaStreamSource(source);
  const mic = new AudioWorkletNode(audio, 'mic');
  mic.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    onSamples(toPcm16(data, audio.sampleRate, SAMPLE_RATE));
  };
  // Browsers only run what leads to the speaker. This node outputs silence.
  input.connect(mic).connect(audio.destination);
  nodes = [input, mic];
}

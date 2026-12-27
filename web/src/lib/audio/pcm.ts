/** 16-bit audio, as everything after the mic uses it. */
export type Samples = Int16Array<ArrayBuffer>;

/** Turns a browser's audio into 16-bit samples at a lower rate, averaging so high sounds don't distort. */
export function toPcm16(input: Float32Array, fromRate: number, toRate: number): Samples {
  const step = Math.max(1, fromRate / toRate);
  const output = new Int16Array(Math.round(input.length / step));
  for (let i = 0; i < output.length; i++) {
    const start = Math.floor(i * step);
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const sample = Math.max(-1, Math.min(1, sum / (end - start)));
    output[i] = Math.round(sample * 32767);
  }
  return output;
}

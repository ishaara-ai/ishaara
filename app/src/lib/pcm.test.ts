import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toPcm16 } from './pcm.ts';

function tone(rate: number, hz = 200) {
  return Float32Array.from({ length: rate / 10 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
}

for (const rate of [48000, 44100, 16000]) {
  test(`100 ms at ${rate} Hz becomes 100 ms at 16 kHz with the same loudness`, () => {
    const samples = toPcm16(tone(rate), rate, 16000);
    assert.equal(samples.length, 1600);
    const rms = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length) / 32767;
    assert.ok(Math.abs(rms - 0.5 / Math.SQRT2) < 0.01, `rms was ${rms}`);
  });
}

test('too loud audio is held at the limit instead of wrapping round', () => {
  assert.deepEqual([...toPcm16(Float32Array.of(2, -2), 16000, 16000)], [32767, -32767]);
});

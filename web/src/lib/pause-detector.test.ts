// Run from app/:  node --experimental-strip-types --test src/lib/pause-detector.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loudness, PauseDetector } from './pause-detector.ts';
import { toWav } from './wav.ts';

const RATE = 16000;

/** 100 ms of noise at about the given loudness. */
function buffer(db: number) {
  const size = 32768 * 10 ** (db / 20) * Math.sqrt(3);
  return Int16Array.from({ length: RATE / 10 }, (_, i) => Math.sin(i * i) * size * 0.82);
}

/** Feeds [loudness, ms] steps and returns the length of each phrase in ms. */
function run(detector: PauseDetector, steps: [db: number, ms: number][]) {
  const phrases: number[] = [];
  for (const [db, ms] of steps) {
    for (let i = 0; i < ms / 100; i++) {
      const phrase = detector.push(buffer(db), RATE);
      if (phrase) phrases.push((phrase.length / RATE) * 1000);
    }
  }
  return phrases;
}

test('the test buffers have the loudness they claim', () => {
  assert.ok(Math.abs(loudness(buffer(-30)) + 30) < 1.5);
});

test('a pause ends a phrase, with a lead-in and a tail', () => {
  assert.deepEqual(run(new PauseDetector(), [[-65, 1000], [-30, 1500], [-65, 2000]]), [2100]);
});

test('each pause gives one phrase', () => {
  const steps: [number, number][] = [[-30, 1000], [-65, 900], [-30, 1000], [-65, 900]];
  assert.equal(run(new PauseDetector(), steps).length, 2);
});

test('short gaps between words do not split a phrase', () => {
  const steps: [number, number][] = [[-30, 800], [-65, 500], [-30, 800], [-65, 1000]];
  assert.equal(run(new PauseDetector(), steps).length, 1);
});

test('silence and short taps give nothing', () => {
  assert.deepEqual(run(new PauseDetector(), [[-65, 5000], [-20, 100], [-65, 2000]]), []);
});

test('steady noise from a fan stops counting as speech', () => {
  const detector = new PauseDetector();
  run(detector, [[-40, 6000]]);
  detector.flush();
  assert.deepEqual(run(detector, [[-40, 5000]]), []);
  assert.equal(run(detector, [[-22, 1500], [-40, 1500]]).length, 1);
});

test('nonstop speech is cut before the 30 second limit', () => {
  const talking = Array.from({ length: 40 }, (): [number, number][] => [[-28, 900], [-60, 100]]);
  const phrases = run(new PauseDetector(), talking.flat());
  assert.equal(phrases.length, 1);
  assert.ok(phrases[0] <= 25_000);
});

test('stopping mid-sentence keeps what was said', () => {
  const detector = new PauseDetector();
  run(detector, [[-30, 1000]]);
  assert.equal(detector.flush()?.length, RATE);
  assert.equal(detector.flush(), null);
});

test('the WAV header matches the audio', async () => {
  const wav = new Uint8Array(await toWav(new Int16Array([1, -1, 300]), RATE).arrayBuffer());
  const view = new DataView(wav.buffer);
  assert.equal(new TextDecoder().decode(wav.slice(0, 4)), 'RIFF');
  assert.equal(view.getUint32(4, true), wav.length - 8);
  assert.equal(view.getUint32(24, true), RATE);
  assert.equal(view.getUint32(40, true), 6);
  assert.equal(view.getInt16(48, true), 300);
});

test('the phrase at the first sign of a pause is exactly the finished phrase', () => {
  const detector = new PauseDetector();
  run(detector, [[-65, 1000], [-30, 1500], [-65, 200]]);
  assert.equal(detector.quiet, false);
  run(detector, [[-65, 100]]);
  assert.equal(detector.quiet, true);
  const early = detector.soFar();
  let phrase: Int16Array | null = null;
  for (let i = 0; i < 5; i++) phrase = detector.push(buffer(-65), RATE);
  assert.deepEqual(phrase, early);
});

test('talking on after a short gap means it was not a pause', () => {
  const detector = new PauseDetector();
  run(detector, [[-30, 1000], [-65, 400]]);
  assert.equal(detector.quiet, true);
  run(detector, [[-30, 100]]);
  assert.equal(detector.quiet, false);
  assert.equal(detector.talking, true);
});

test('talking starts with the first sound, and a bump is never sent early', () => {
  const detector = new PauseDetector();
  run(detector, [[-65, 500], [-20, 100]]);
  assert.equal(detector.talking, true);
  assert.equal(detector.soFar().length, (RATE * 400) / 1000);
  run(detector, [[-65, 400]]);
  assert.equal(detector.quiet, false);
});

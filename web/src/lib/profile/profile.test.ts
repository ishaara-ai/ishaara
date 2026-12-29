import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addTime, minutesOn, partOfDay } from './profile.ts';
import { LANGUAGES, OFFERED, offeredOr } from './words.ts';

const at = (hour: number, day = 27) => new Date(2026, 11, day, hour, 30);

test('the greeting is morning, afternoon or evening, and never night', () => {
  assert.equal(partOfDay(at(5)), 'morning');
  assert.equal(partOfDay(at(11)), 'morning');
  assert.equal(partOfDay(at(12)), 'afternoon');
  assert.equal(partOfDay(at(17)), 'evening');
  assert.equal(partOfDay(at(23)), 'evening');
  assert.equal(partOfDay(at(3)), 'evening');
});

test('minutes add up over a day and start again the next', () => {
  const first = addTime(null, 20, at(9));
  assert.equal(minutesOn(first, at(9)), 1);
  const second = addTime(first, 160, at(20));
  assert.equal(minutesOn(second, at(20)), 3);
  assert.equal(minutesOn(second, at(0, 28)), 0);
  assert.deepEqual(addTime(second, 60, at(9, 28)).seconds, 60);
});

test('only English and Hindi can be chosen, and older choices fall back', () => {
  assert.deepEqual(OFFERED.map(({ code }) => code), ['en', 'hi']);
  assert.equal(offeredOr('hi', 'en'), 'hi');
  assert.equal(offeredOr('bn', 'en'), 'en');
});

test('no text is missing in any language', () => {
  for (const { english, words } of LANGUAGES) {
    for (const [key, text] of Object.entries(words)) assert.ok(text.trim(), `${english} ${key}`);
  }
});

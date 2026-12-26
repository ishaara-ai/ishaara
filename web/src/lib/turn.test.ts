// Run from app/:  node --experimental-strip-types --test src/lib/turn.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Suggestion } from './api.ts';
import { START, turnReducer, type TurnAction, type TurnState } from './turn.ts';

const yes: Suggestion = { label: 'Haan zaroor', text: 'Haan, zaroor aaunga.', tone: 'warm' };
const late: Suggestion = { label: 'Late', text: 'Thoda late ho jaunga.', tone: 'neutral' };
const when: Suggestion = { label: 'Kab?', text: 'Kitne baje aana hai?', tone: 'neutral' };

function run(actions: TurnAction[], from: TurnState = START) {
  return actions.reduce(turnReducer, from);
}

const phrase = (text: string): TurnAction[] => [{ type: 'phrase' }, { type: 'heard', text }];
const suggested = (heard: string, ...suggestions: Suggestion[]): TurnAction => ({
  type: 'suggested',
  heard,
  suggestions,
});
const toggle = (suggestion: Suggestion): TurnAction => ({ type: 'toggle', suggestion });

const asked = run([...phrase('Aaoge?'), suggested('Aaoge?', yes, late)]);

test('each phrase adds to the captions and asks for suggestions', () => {
  const state = run([...phrase('Sunday ko birthday hai.'), ...phrase('Aaoge?')]);
  assert.equal(state.heard, 'Sunday ko birthday hai. Aaoge?');
  assert.equal(state.wanted, true);
  assert.equal(state.pending, 0);
});

test('one pick is ready at once, and two wait to be joined', () => {
  const one = run([toggle(yes)], asked);
  assert.deepEqual(one.draft, { text: yes.text, tone: 'warm' });
  const two = run([toggle(late)], one);
  assert.equal(two.draft, null);
  const joined = run([{ type: 'composed', text: 'Aaunga, par late.' }], two);
  assert.deepEqual(joined.draft, { text: 'Aaunga, par late.', tone: 'neutral' });
  assert.deepEqual(run([toggle(late)], joined).draft, { text: yes.text, tone: 'warm' });
});

test('suggestions hold still while answering, then catch up', () => {
  const picked = run([toggle(yes), ...phrase('Bolo na.')], asked);
  assert.equal(picked.heard, 'Aaoge? Bolo na.');
  assert.equal(picked.wanted, false);
  assert.equal(run([toggle(yes)], picked).wanted, true);
});

test('unpicking does not reload suggestions that are still right', () => {
  assert.equal(run([toggle(yes), toggle(yes)], asked).wanted, false);
});

test('picking stops a reload that would replace the buttons', () => {
  const reloading = run(phrase('Bolo na.'), asked);
  assert.equal(reloading.wanted, true);
  assert.equal(run([toggle(yes)], reloading).wanted, false);
});

test('more keeps the picks and remembers every label shown', () => {
  const state = run([toggle(yes), { type: 'more' }, suggested('Aaoge?', when)], asked);
  assert.deepEqual(state.picks, [yes]);
  assert.deepEqual(state.shown, ['Haan zaroor', 'Late', 'Kab?']);
});

test('their own words replace the picks', () => {
  const state = run([toggle(yes), { type: 'edited', text: ' Shayad. ' }], asked);
  assert.deepEqual(state.picks, []);
  assert.equal(state.draft?.text, 'Shayad.');
  assert.equal(run([{ type: 'edited', text: ' ' }], state).draft, null);
});

test('speaking moves the turn to history', () => {
  const speak: TurnAction[] = [
    toggle(yes),
    { type: 'speak', text: yes.text, from: 'draft' },
    { type: 'spoken' },
  ];
  const state = run(speak, asked);
  assert.deepEqual(state.history, [
    { who: 'family', text: 'Aaoge?' },
    { who: 'user', text: yes.text },
  ]);
  assert.equal(state.heard, '');
  assert.equal(state.draft, null);
  assert.equal(state.wanted, false);
});

test('words that arrive while speaking start the next turn', () => {
  const state = run(
    [
      { type: 'phrase' },
      toggle(yes),
      { type: 'speak', text: yes.text, from: 'draft' },
      { type: 'heard', text: 'Kitne baje?' },
      { type: 'spoken' },
    ],
    asked
  );
  assert.equal(state.heard, 'Kitne baje?');
  assert.equal(state.wanted, true);
  assert.equal(state.history[0].text, 'Aaoge?');
});

test('Ek minute leaves the turn as it was', () => {
  const state = run(
    [{ type: 'speak', text: 'Ek minute', from: 'hold' }, { type: 'spoken' }],
    asked
  );
  assert.deepEqual(state, asked);
});

test('a quick Haan keeps an unfinished answer', () => {
  const picked = run([toggle(late)], asked);
  const haan: TurnAction[] = [{ type: 'speak', text: 'Haan', from: 'answer' }, { type: 'spoken' }];
  assert.deepEqual(run(haan, picked), picked);
});

test('stopping clears a finished conversation but keeps an unanswered question', () => {
  assert.equal(run([{ type: 'ended' }], asked).heard, 'Aaoge?');
  const done = run(
    [{ type: 'speak', text: 'Haan', from: 'answer' }, { type: 'spoken' }],
    asked
  );
  assert.equal(done.history.length, 2);
  assert.deepEqual(run([{ type: 'ended' }], done), START);
});

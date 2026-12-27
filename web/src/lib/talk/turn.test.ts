// Run from web/:  npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Suggestion } from '../server/api.ts';
import { ownWords, START, turnReducer, type TurnAction, type TurnState } from './turn.ts';

const yes: Suggestion = { label: 'Haan zaroor', text: 'Haan, zaroor aaunga.', tone: 'warm' };
const late: Suggestion = { label: 'Late', text: 'Thoda late ho jaunga.', tone: 'neutral' };
const when: Suggestion = { label: 'Kab?', text: 'Kitne baje aana hai?', tone: 'neutral' };

function run(actions: TurnAction[], from: TurnState = START) {
  return actions.reduce(turnReducer, from);
}

const phrase = (text: string): TurnAction[] => [{ type: 'phrase' }, { type: 'heard', id: 0, text }];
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

test('more keeps the picks and remembers every answer shown', () => {
  const state = run([toggle(yes), { type: 'more' }, suggested('Aaoge?', when)], asked);
  assert.deepEqual(state.picks, [yes]);
  assert.deepEqual(state.shown, [yes, late, when]);
  const twice = run([{ type: 'more' }, suggested('Aaoge?', yes)], state);
  assert.deepEqual(twice.shown, [yes, late, when, yes]);
});

test('when more finds nothing, the old answers stay and it can be tried again', () => {
  const failed: TurnAction = { type: 'suggestFailed', message: 'No new answers.' };
  const state = run([{ type: 'more' }, failed], asked);
  assert.deepEqual(state.suggestions, [yes, late]);
  const again = run([{ type: 'retry' }], state);
  assert.equal(again.wanted && again.more, true);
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
      { type: 'heard', id: 0, text: 'Kitne baje?' },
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

test('stopping keeps the talk, and leaves an empty one', () => {
  assert.deepEqual(run([{ type: 'ended' }], asked), asked);
  const done = run(
    [{ type: 'speak', text: 'Haan', from: 'answer' }, { type: 'spoken' }],
    asked
  );
  assert.equal(done.history.length, 2);
  assert.deepEqual(run([{ type: 'ended' }], done), done);
  assert.deepEqual(run([{ type: 'newTalk' }, { type: 'ended' }], done), START);
});

test('a new talk starts empty, and undo brings the old one back', () => {
  const picked = run([toggle(yes)], asked);
  const fresh = run([{ type: 'newTalk' }], picked);
  assert.deepEqual({ ...fresh, previous: null }, START);
  assert.deepEqual(run([{ type: 'undo' }], fresh), picked);
  assert.deepEqual(run([{ type: 'forget' }, { type: 'undo' }], fresh), START);
});

test('nothing from the old talk reaches the new one', () => {
  const answered = run(
    [{ type: 'speak', text: 'Haan', from: 'answer' }, { type: 'spoken' }, { type: 'phrase' }],
    asked
  );
  const fresh = run([{ type: 'newTalk' }], answered);
  assert.equal(fresh.pending, 0);
  const next = run([...phrase('Doctor aaye?'), { type: 'offer' }], fresh);
  assert.equal(next.heard, 'Doctor aaye?');
  assert.deepEqual(next.history, []);
  assert.deepEqual(next.target?.before, []);
});

test('undo goes away once someone speaks or the user starts a reply', () => {
  const fresh = run([{ type: 'newTalk' }], asked);
  assert.equal(run([{ type: 'words', id: 1, text: 'Doctor' }], fresh).previous, null);
  assert.equal(run(phrase('Doctor aaye?'), fresh).previous, null);
  assert.equal(run([{ type: 'show', panel: 'typing' }], fresh).previous, null);
  // A noise is not someone speaking.
  const noise: TurnAction[] = [{ type: 'phrase' }, { type: 'missed', id: 1, problem: null }];
  assert.notEqual(run(noise, fresh).previous, null);
});

test('undo keeps a phrase that is still being written down', () => {
  const back = run([{ type: 'newTalk' }, { type: 'phrase' }, { type: 'undo' }], asked);
  assert.equal(back.pending, 1);
  const state = run([{ type: 'heard', id: 1, text: 'Bolo na.' }], back);
  assert.equal(state.pending, 0);
  assert.equal(state.heard, 'Aaoge? Bolo na.');
});

const talk = run([...phrase('Bua ka phone aaya tha.'), ...phrase('Tumhe chalna hai na?')]);
const offered = run([{ type: 'offer' }], talk);

test('a question opens a reply with the lines before it, and a statement does not', () => {
  assert.equal(offered.panel, 'reply');
  assert.equal(offered.target?.text, 'Tumhe chalna hai na?');
  assert.deepEqual(offered.target?.before, [{ who: 'family', text: 'Bua ka phone aaya tha.' }]);
  assert.equal(offered.wanted, true);
  assert.equal(run([...phrase('Achha.'), { type: 'offer' }], talk).panel, 'closed');
});

test('answers to a line hold still while the talk goes on, even before a pick', () => {
  const ready = run([suggested('Tumhe chalna hai na?', yes, late)], offered);
  const later = run([...phrase('Kitne baje?'), { type: 'offer' }], ready);
  assert.equal(later.target?.text, 'Tumhe chalna hai na?');
  assert.deepEqual(later.suggestions, [yes, late]);
  assert.equal(later.wanted, false);
  assert.equal(later.lines.length, 3);
});

test('typing before the answers arrive does not cancel them', () => {
  assert.equal(run([{ type: 'typed', text: 'Shayad' }], offered).wanted, true);
});

test('tapping an older line replies to that one', () => {
  const state = run([{ type: 'reply', id: talk.lines[0].id }], offered);
  assert.equal(state.target?.text, 'Bua ka phone aaya tha.');
  assert.deepEqual(state.target?.before, []);
  assert.equal(state.wanted, true);
});

test('folding keeps a started reply and drops an empty one', () => {
  const ready = run([suggested('Tumhe chalna hai na?', yes)], offered);
  const kept = run([toggle(yes), { type: 'fold' }, { type: 'unfold' }], ready);
  assert.equal(kept.panel, 'reply');
  assert.deepEqual(kept.picks, [yes]);
  assert.equal(run([{ type: 'fold' }], ready).target, null);
});

test('typed words join the picks, and picks join an edited sentence', () => {
  const state = run([toggle(yes), { type: 'typed', text: ' meetha main laaunga ' }], asked);
  assert.deepEqual(state.picks.map((pick) => pick.text), [yes.text, 'meetha main laaunga']);
  assert.equal(state.draft, null);
  assert.equal(ownWords(state), 'meetha main laaunga');
  assert.deepEqual(run([{ type: 'typed', text: '' }], state).picks, [yes]);
  const edited = run([{ type: 'edited', text: 'Shayad.' }, toggle(late)], asked);
  assert.deepEqual(edited.picks.map((pick) => pick.text), ['Shayad.', late.text]);
});

test('a spoken reply goes before what was said after the tap, and that can open the next reply', () => {
  const state = run(
    [
      suggested('Tumhe chalna hai na?', yes),
      toggle(yes),
      { type: 'phrase' },
      { type: 'speak', text: yes.text, from: 'draft' },
      { type: 'heard', id: 0, text: 'Kitne baje?' },
      { type: 'offer' },
      { type: 'spoken' },
      { type: 'offer' },
    ],
    offered
  );
  assert.deepEqual(
    state.lines.map((line) => line.text),
    ['Bua ka phone aaya tha.', 'Tumhe chalna hai na?', yes.text, 'Kitne baje?']
  );
  assert.equal(new Set(state.lines.map((line) => line.id)).size, 4);
  assert.deepEqual(state.history, [
    { who: 'family', text: 'Tumhe chalna hai na?' },
    { who: 'user', text: yes.text },
  ]);
  assert.equal(state.target?.text, 'Kitne baje?');
});

test('guesses do not change while they are on screen', () => {
  const guessing = run([{ type: 'show', panel: 'guesses' }, ...phrase('Bolo na.')], asked);
  assert.deepEqual(guessing.suggestions, [yes, late]);
  assert.equal(guessing.wanted, false);
  assert.equal(run([{ type: 'fold' }], guessing).wanted, true);
});

test('guesses for an older line are never offered', () => {
  const guess: TurnAction = { type: 'show', panel: 'guesses' };
  const loading = run([...phrase('Khana kha lo.'), guess], asked);
  assert.deepEqual(loading.suggestions, []);
  assert.equal(loading.wanted, true);
  const loaded = run([suggested('Aaoge? Khana kha lo.', late)], loading);
  assert.deepEqual(loaded.suggestions, [late]);

  const failed: TurnAction = { type: 'suggestFailed', message: 'Offline' };
  assert.deepEqual(run([failed], loading).suggestions, []);
  // The request had already failed when the hand was tapped, so it is tried again.
  const retried = run([...phrase('Khana kha lo.'), failed, guess], asked);
  assert.deepEqual(retried.suggestions, []);
  assert.equal(retried.wanted, true);
});

test('guesses that are up to date show at once', () => {
  const state = run([{ type: 'show', panel: 'guesses' }], asked);
  assert.deepEqual(state.suggestions, [yes, late]);
  assert.equal(state.wanted, false);
});

const words = (id: number, text: string): TurnAction => ({ type: 'words', id, text });

test('live words show until the final text takes their place', () => {
  const talking = run([words(1, 'Khana'), words(1, 'Khana kha liya')]);
  assert.deepEqual(talking.live, [{ id: 1, text: 'Khana kha liya' }]);
  assert.equal(talking.heard, '');
  assert.equal(talking.wanted, false);
  const done = run([{ type: 'phrase' }, { type: 'heard', id: 1, text: 'Khana kha liya?' }], talking);
  assert.deepEqual(done.live, []);
  assert.equal(done.lines.length, 1);
});

test('a late guess does not come back after the final text', () => {
  const done = run([words(1, 'Khana'), { type: 'phrase' }, { type: 'heard', id: 1, text: 'Khana?' }]);
  assert.deepEqual(run([words(1, 'Khana')], done).live, []);
});

test('the final text of one phrase leaves the next one on screen', () => {
  const both = run([words(1, 'Khana'), { type: 'phrase' }, words(2, 'Chai')]);
  const state = run([{ type: 'heard', id: 1, text: 'Khana?' }], both);
  assert.deepEqual(state.live, [{ id: 2, text: 'Chai' }]);
});

test('a noise or a missed phrase leaves no guess behind', () => {
  assert.deepEqual(run([words(1, 'Hm'), words(1, '')]).live, []);
  const missed: TurnAction[] = [{ type: 'phrase' }, { type: 'missed', id: 1, problem: null }];
  assert.deepEqual(run([words(1, 'Hm'), ...missed]).live, []);
});

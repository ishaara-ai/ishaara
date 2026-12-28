// Run from web/:  npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Suggestion } from '../server/api.ts';
import {
  askingAbout,
  GO_ON,
  hardToHear,
  hasNewTalk,
  isPicked,
  lastOwnLine,
  needsAnswers,
  START,
  turnReducer,
  type Draft,
  type TurnAction,
  type TurnState,
} from './turn.ts';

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
  const warm: Draft = { text: yes.text, mood: null, tone: 'warm', heard: 'Aaoge?' };
  assert.deepEqual(one.draft, warm);
  const two = run([toggle(late)], one);
  assert.equal(two.draft, null);
  const joined = run([{ type: 'composed', text: 'Aaunga, par late.' }], two);
  assert.deepEqual(joined.draft, { ...warm, text: 'Aaunga, par late.' });
  assert.deepEqual(run([toggle(late)], joined).draft, warm);
});

test('joined answers keep their only mood, and none when moods differ', () => {
  const no: Suggestion = { label: 'Nahi', text: 'Nahi aaunga.', tone: 'annoyed' };
  const composed: TurnAction = { type: 'composed', text: 'Joined.' };
  assert.equal(run([toggle(late), toggle(yes), composed], asked).draft?.tone, 'warm');
  assert.equal(run([toggle(yes), toggle(no), composed], asked).draft?.tone, 'neutral');
  assert.equal(run([toggle(late), toggle(when), composed], asked).draft?.tone, 'neutral');
});

test('a chosen mood wins over the answers, and lasts for one sentence', () => {
  const tired: TurnAction = { type: 'mood', mood: 'tired' };
  const picked = run([toggle(yes), tired], asked);
  assert.equal(picked.draft?.mood, 'tired');
  const joined = run([toggle(late), { type: 'composed', text: 'Joined.' }], picked);
  assert.equal(joined.draft?.mood, 'tired');
  assert.equal(run([{ type: 'edited', text: 'Mera jawab' }], joined).draft?.mood, 'tired');
  const cleared = run([{ type: 'clear' }], picked);
  assert.equal(cleared.mood, null);
  assert.equal(run([{ type: 'unclear' }], cleared).draft?.mood, 'tired');
  assert.equal(run([{ type: 'mood', mood: null }], picked).draft?.mood, null);
  const said = run([{ type: 'speak', text: yes.text, from: 'draft' }, { type: 'spoken' }], picked);
  assert.equal(said.mood, null);
});

test('a mood can be chosen first, and folding an empty sheet forgets it', () => {
  const first = run([{ type: 'mood', mood: 'joking' }], asked);
  assert.equal(first.draft, null);
  assert.equal(run([{ type: 'edited', text: 'Arre' }], first).draft?.mood, 'joking');
  assert.equal(run([{ type: 'fold' }], first).mood, null);
});

test('the mood is worked out from the line being answered', () => {
  const typed: TurnAction = { type: 'edited', text: 'Theek hai.' };
  const id = asked.lines[0].id;
  assert.equal(run([{ type: 'reply', id }, typed], asked).draft?.heard, 'Aaoge?');
  // A new topic, or more on the user's own line, answers nobody.
  assert.equal(run([{ type: 'begin', panel: 'reply' }, typed], asked).draft?.heard, '');
  const speak: TurnAction = { type: 'speak', text: yes.text, from: 'draft' };
  const said = run([toggle(yes), speak, { type: 'spoken' }], asked);
  const own = said.lines.at(-1)!;
  assert.equal(own.who, 'user');
  assert.equal(run([{ type: 'reply', id: own.id }, typed], said).draft?.heard, '');
});

test('choosing the mood it already has keeps the fetched clip', () => {
  const picked = run([toggle(yes), { type: 'mood', mood: 'warm' }], asked);
  assert.equal(run([{ type: 'mood', mood: 'warm' }], picked).draft, picked.draft);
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
  const failed: TurnAction = { type: 'suggestFailed', problem: 'nothingNew' };
  const state = run([{ type: 'more' }, failed], asked);
  assert.deepEqual(state.suggestions, [yes, late]);
  const again = run([{ type: 'retry' }], state);
  assert.equal(again.wanted && again.more, true);
});

test('their own words replace the picks', () => {
  const state = run([toggle(yes), { type: 'edited', text: 'Shayad ' }], asked);
  assert.deepEqual(state.picks, []);
  // The space stays, since another word is coming.
  assert.equal(state.draft?.text, 'Shayad ');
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

const begin: TurnAction = { type: 'begin', panel: 'closed' };
const end: TurnAction = { type: 'end' };

test('a talk starts empty, and undo brings back the one that ended', () => {
  const picked = run([toggle(yes)], { ...asked, open: true });
  const over = run([end], picked);
  assert.deepEqual({ ...over, previous: null }, START);
  assert.deepEqual(run([{ type: 'undo' }], over), picked);
  assert.deepEqual(run([{ type: 'forget' }, { type: 'undo' }], over), START);
  assert.deepEqual(run([begin], over), { ...START, open: true });
});

test('ending a talk where nothing was said leaves nothing to undo', () => {
  assert.equal(run([begin, end]).previous, null);
});

test('a talk that is brought back is not still speaking', () => {
  const speaking = run([{ type: 'speak', text: 'Haan', from: 'answer' }], asked);
  assert.equal(run([end, { type: 'undo' }], speaking).speaking, null);
});

test('nothing from the old talk reaches the new one', () => {
  const answered = run(
    [{ type: 'speak', text: 'Haan', from: 'answer' }, { type: 'spoken' }, { type: 'phrase' }],
    asked
  );
  const fresh = run([end, begin], answered);
  assert.equal(fresh.pending, 0);
  const next = run([...phrase('Doctor aaye?'), { type: 'offer' }], fresh);
  assert.equal(next.heard, 'Doctor aaye?');
  assert.deepEqual(next.history, []);
  assert.deepEqual(next.target?.before, []);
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
  assert.equal(run([{ type: 'edited', text: 'Shayad' }], offered).wanted, true);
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

test('answers go into a typed sentence and out again, and leave the rest alone', () => {
  const typed = run([toggle(yes), { type: 'edited', text: 'Haan ji, pakka.' }], asked);
  const both = run([toggle(late)], typed);
  assert.equal(both.draft?.text, `Haan ji, pakka. ${late.text}`);
  assert.equal(isPicked(both, late), true);
  assert.equal(isPicked(both, yes), false);
  assert.equal(run([toggle(late)], both).draft?.text, 'Haan ji, pakka.');
});

test('a cleared answer can be brought back until another is started', () => {
  const cleared = run([toggle(yes), { type: 'clear' }], asked);
  assert.equal(cleared.draft, null);
  const back = run([{ type: 'unclear' }], cleared);
  assert.deepEqual([back.draft?.text, back.picks, back.cleared], [yes.text, [yes], null]);
  assert.equal(run([toggle(late)], cleared).cleared, null);
  const typed = run([{ type: 'edited', text: 'Shayad' }, { type: 'clear' }, { type: 'unclear' }], asked);
  assert.equal(typed.draft?.text, 'Shayad');
  assert.equal(typed.edited, true);
});

test('the user can add to their own line', () => {
  const said = run(
    [
      suggested('Tumhe chalna hai na?', yes),
      toggle(yes),
      { type: 'speak', text: yes.text, from: 'draft' },
      { type: 'spoken' },
    ],
    offered
  );
  const own = lastOwnLine(said);
  assert.equal(own?.text, yes.text);
  const adding = run([{ type: 'reply', id: own!.id }], said);
  assert.equal(adding.target?.who, 'user');
  assert.equal(askingAbout(adding), GO_ON);
  assert.equal(adding.wanted, true);
  // The line itself is part of what the suggestions follow from.
  assert.deepEqual(adding.target?.before.at(-1), { who: 'user', text: yes.text });
  const more = run(
    [
      suggested(GO_ON, late),
      toggle(late),
      { type: 'speak', text: late.text, from: 'draft' },
      { type: 'spoken' },
    ],
    adding
  );
  assert.deepEqual(more.lines.slice(-2).map((line) => line.text), [yes.text, late.text]);
  // Nobody said the stand-in line, so it's not in the history.
  assert.deepEqual(more.history.slice(-2), [
    { who: 'user', text: yes.text },
    { who: 'user', text: late.text },
  ]);
  // Adding to another line asks again, even though the question looks the same.
  assert.equal(run([{ type: 'reply', id: lastOwnLine(more)!.id }], more).wanted, true);
});

test('trying again does not replace answers that are still right', () => {
  assert.equal(needsAnswers(asked), false);
  const failed = run([{ type: 'silenced', problem: 'offline' }, { type: 'retry' }], asked);
  assert.equal(failed.wanted, false);
  assert.equal(failed.problem, null);
});

test('trying again clears a failed upload, and keeps answers that are still right', () => {
  const failed = run([{ type: 'phrase' }, { type: 'missed', id: 1, problem: 'offline' }], asked);
  assert.equal(failed.problem, 'offline');
  const state = run([{ type: 'retry' }], failed);
  assert.equal(state.problem, null);
  assert.equal(state.wanted, false);
  assert.deepEqual(state.suggestions, [yes, late]);
});

test('there is new talk from the first live words until the user replies', () => {
  assert.equal(hasNewTalk(START), false);
  assert.equal(hasNewTalk(run([{ type: 'words', id: 1, text: 'Aao' }])), true);
  assert.equal(hasNewTalk(asked), true);
  const speak: TurnAction = { type: 'speak', text: yes.text, from: 'draft' };
  const replied = run([toggle(yes), speak, { type: 'spoken' }], asked);
  assert.equal(hasNewTalk(replied), false);
  assert.equal(hasNewTalk(run([{ type: 'words', id: 1, text: 'Achha' }], replied)), true);
  assert.equal(hasNewTalk(run(phrase('Achha.'), replied)), true);
});

test('sound without words, a few times in a row, is hard to hear', () => {
  const noise: TurnAction[] = [{ type: 'phrase' }, { type: 'missed', id: 1, problem: null }];
  const twice = run([...noise, ...noise]);
  assert.equal(hardToHear(twice), false);
  const loud = run(noise, twice);
  assert.equal(hardToHear(loud), true);
  assert.equal(hardToHear(run(phrase('Achha.'), loud)), false);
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
  // What was said after the tap still needs an answer, so it's not history yet.
  assert.deepEqual(state.history, [
    { who: 'family', text: 'Bua ka phone aaya tha.' },
    { who: 'family', text: 'Tumhe chalna hai na?' },
    { who: 'user', text: yes.text },
  ]);
  assert.equal(state.target?.text, 'Kitne baje?');
});

test('the whole talk goes with a question, up to what the server takes', () => {
  const reply: TurnAction[] = [{ type: 'speak', text: 'Haan', from: 'answer' }, { type: 'spoken' }];
  const turns = (count: number) =>
    Array.from({ length: count }, (_, n) => [...phrase(`Line ${n}`), ...phrase(`${n}?`), ...reply]);
  const short = run(turns(8).flat());
  assert.equal(short.history.length, 24);
  assert.deepEqual(short.history[0], { who: 'family', text: 'Line 0' });
  const long = run([...turns(30).flat(), ...phrase('Aaoge?'), { type: 'offer' }]);
  assert.equal(long.history.length, 60);
  assert.equal(long.target?.before.length, 59);
  assert.deepEqual(long.target?.before.at(-1), { who: 'user', text: 'Haan' });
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

  const failed: TurnAction = { type: 'suggestFailed', problem: 'offline' };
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

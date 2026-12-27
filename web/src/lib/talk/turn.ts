import type { Line, Suggestion, Tone } from '@/lib/server/api';

export type Draft = { text: string; tone: Tone };
export type Problem = { message: string; fix?: 'retry' };

/** One line of the conversation on screen. */
type TalkLine = { id: number; who: Line['who']; text: string };

/** The family line being answered, with the lines said just before it. */
type Target = { id: number; text: string; before: Line[] };

/** What covers the lower part of the screen. `typing` adds words, `editing` rewrites the sentence. */
type Panel = 'closed' | 'reply' | 'guesses' | 'typing' | 'editing';

/** The line being spoken now. */
type Speaking = {
  text: string;
  /** What `heard` was at the tap. Anything after it belongs to the next turn. */
  answered: string;
  /** The newest line on screen at the tap. The spoken line goes after it. */
  after: number;
  /** Whether the turn is over once it has been said. */
  endsTurn: boolean;
};

export type TurnState = {
  /** What family has said since the user's last reply. */
  heard: string;
  /** Phrases still being turned into text. */
  pending: number;
  /** Quick guesses at phrases that have no final text yet, oldest first. They still change. */
  live: { id: number; text: string }[];
  /** The newest phrase that needs no more guesses. They can arrive late. */
  settled: number;
  history: Line[];
  suggestions: Suggestion[];
  /** Every label shown for this question, so "More" can offer new ones. */
  shown: string[];
  /** What the suggestions answer. It can be behind `heard` while the user is choosing. */
  question: string;
  /** True while new suggestions are needed. */
  wanted: boolean;
  /** True to replace the suggestions with different ones for the same question. */
  more: boolean;
  picks: Suggestion[];
  /** The sentence to speak. Null while nothing is picked, or while picks are being joined. */
  draft: Draft | null;
  speaking: Speaking | null;
  problem: Problem | null;
  /** Everything said, oldest first. */
  lines: TalkLine[];
  /** Null while no particular line is being answered. */
  target: Target | null;
  panel: Panel;
  /** The talk before this one, while "New talk" can still be undone. */
  previous: TurnState | null;
};

export type TurnAction =
  | { type: 'phrase' }
  | { type: 'words'; id: number; text: string }
  | { type: 'heard'; id: number; text: string }
  | { type: 'missed'; id: number; problem: Problem | null }
  | { type: 'suggested'; heard: string; suggestions: Suggestion[] }
  | { type: 'suggestFailed'; message: string }
  | { type: 'more' }
  | { type: 'retry' }
  | { type: 'toggle'; suggestion: Suggestion }
  | { type: 'composed'; text: string }
  | { type: 'edited'; text: string }
  | { type: 'typed'; text: string }
  | { type: 'clear' }
  | { type: 'offer' }
  | { type: 'reply'; id: number }
  | { type: 'show'; panel: Panel }
  | { type: 'fold' }
  | { type: 'unfold' }
  | { type: 'newTalk' }
  | { type: 'undo' }
  | { type: 'forget' }
  | { type: 'speak'; text: string; from: 'draft' | 'answer' | 'hold' }
  | { type: 'spoken' }
  | { type: 'silenced'; problem: Problem | null }
  | { type: 'problem'; problem: Problem | null }
  | { type: 'ended' };

export const START: TurnState = {
  heard: '',
  pending: 0,
  live: [],
  settled: 0,
  history: [],
  suggestions: [],
  shown: [],
  question: '',
  wanted: false,
  more: false,
  picks: [],
  draft: null,
  speaking: null,
  problem: null,
  lines: [],
  target: null,
  panel: 'closed',
  previous: null,
};

/** The reply sheet has room for this many. The rest can still come up under "More". */
export const MAX_ANSWERS = 5;

const MAX_LINES = 60;

// The server takes no more than this.
const MAX_HISTORY = 6;

/** Whether `list` has this answer. New suggestions are new objects, so compare what they say. */
export function includesAnswer(list: Suggestion[], answer: Suggestion) {
  return list.some((item) => item.text === answer.text);
}

/** Marks a pick that holds the user's own words. Suggestions always have a label. */
const OWN_WORDS = '';

function ownPick(text: string, tone: Tone = 'neutral'): Suggestion {
  return { label: OWN_WORDS, text, tone };
}

/** The picks, with an edited sentence counted as one, so adding to it doesn't lose it. */
function parts({ picks, draft }: TurnState): Suggestion[] {
  return picks.length === 0 && draft ? [ownPick(draft.text, draft.tone)] : picks;
}

/** What the user typed for this answer, if anything. */
export function ownWords(state: TurnState): string {
  return parts(state).find((pick) => pick.label === OWN_WORDS)?.text ?? '';
}

/** The picks said one after another. They still mean what the user chose. */
export function joinPicks(picks: Suggestion[]) {
  return picks.map((pick) => pick.text).join(' ');
}

/** What needs an answer: the chosen line, or everything said since the last reply. */
export function askingAbout(state: TurnState): string {
  return state.target?.text ?? state.heard;
}

function isQuestion(text: string) {
  return /[?？]["'”’]?\s*$/.test(text);
}

function nextId(lines: TalkLine[]) {
  return lines.reduce((highest, line) => Math.max(highest, line.id), 0) + 1;
}

export function hasAnswer(state: TurnState) {
  return state.picks.length > 0 || state.draft !== null;
}

/** Suggestions never change under the user's finger once they've started an answer. */
function answering(state: TurnState) {
  return hasAnswer(state) || state.speaking !== null;
}

/** Asks for new suggestions if family has said more since the last ones. */
function refresh(state: TurnState): TurnState {
  const asking = askingAbout(state);
  const behind = asking !== '' && asking !== state.question;
  if (answering(state)) {
    // A chosen line keeps its question, so answers still on their way are the right ones.
    const right = state.target !== null || (state.more && !behind);
    return { ...state, wanted: state.wanted && right };
  }
  // Guesses speak on one tap, so they must not change while they are on screen.
  const guessing = state.panel === 'guesses' && state.suggestions.length > 0 && !state.wanted;
  if (!behind || guessing) return state;
  return { ...state, wanted: true, more: false };
}

/** Starts an answer to one line. The line stays still while the talk goes on. */
function replyTo(state: TurnState, id: number): TurnState {
  if (state.speaking) return state;
  if (state.target?.id === id) return { ...state, panel: 'reply' };
  const index = state.lines.findIndex((line) => line.id === id && line.who === 'family');
  if (index < 0) return state;
  const { text } = state.lines[index];
  const before = state.lines
    .slice(Math.max(0, index - MAX_HISTORY), index)
    .map((line): Line => ({ who: line.who, text: line.text }));
  const fresh = state.question === text;
  return {
    ...state,
    target: { id, text, before },
    panel: 'reply',
    picks: [],
    draft: null,
    suggestions: fresh ? state.suggestions : [],
    shown: fresh ? state.shown : [],
    wanted: !fresh,
    more: false,
    problem: null,
  };
}

/** Puts the user's own spoken line where it was said, before anything that came after the tap. */
function addSpoken(lines: TalkLine[], { text, after }: Speaking): TalkLine[] {
  const at = lines.findLastIndex((line) => line.id === after) + 1;
  const mine: TalkLine = { id: nextId(lines), who: 'user', text };
  return [...lines.slice(0, at), mine, ...lines.slice(at)];
}

/** Drops the guesses for a phrase, now that it has its final text or turned out to be noise. */
function settle(state: TurnState, id: number): TurnState {
  const live = state.live.filter((guess) => guess.id !== id);
  return { ...state, live, settled: Math.max(state.settled, id) };
}

function draftFor(picks: Suggestion[]): Draft | null {
  return picks.length === 1 ? { text: picks[0].text, tone: picks[0].tone } : null;
}

/** The tone for joined answers: their shared one, or neutral when they differ. */
function sharedTone(picks: Suggestion[]): Tone {
  return picks.every((pick) => pick.tone === picks[0].tone) ? picks[0].tone : 'neutral';
}

export function turnReducer(state: TurnState, action: TurnAction): TurnState {
  switch (action.type) {
    case 'phrase':
      return { ...state, pending: state.pending + 1 };
    case 'words': {
      const { id, text } = action;
      if (!text) return settle(state, id);
      if (id <= state.settled) return state;
      // The same guess can come twice, which shouldn't redraw the screen.
      const last = state.live.at(-1);
      if (last?.id === id && last.text === text) return state;
      const live = [...state.live.filter((guess) => guess.id !== id), { id, text }];
      return { ...state, live, previous: null };
    }
    case 'heard':
      return refresh({
        ...settle(state, action.id),
        pending: state.pending - 1,
        heard: `${state.heard} ${action.text}`.trim(),
        lines: [
          ...state.lines,
          { id: nextId(state.lines), who: 'family' as const, text: action.text },
        ].slice(-MAX_LINES),
        problem: null,
        previous: null,
      });
    case 'missed':
      return {
        ...settle(state, action.id),
        pending: state.pending - 1,
        problem: action.problem ?? state.problem,
      };
    case 'suggested': {
      const labels = action.suggestions.map((suggestion) => suggestion.label);
      return {
        ...state,
        suggestions: action.suggestions,
        shown: state.more ? [...state.shown, ...labels] : labels,
        question: action.heard,
        wanted: false,
        more: false,
        problem: null,
      };
    }
    case 'suggestFailed':
      return { ...state, wanted: false, problem: { message: action.message, fix: 'retry' } };
    case 'more':
      return { ...state, wanted: true, more: true };
    case 'retry':
      return { ...state, wanted: true, problem: null };
    case 'toggle': {
      const { suggestion } = action;
      const current = parts(state);
      const picks = includesAnswer(current, suggestion)
        ? current.filter((pick) => pick.text !== suggestion.text)
        : [...current, suggestion];
      return refresh({ ...state, picks, draft: draftFor(picks) });
    }
    case 'typed': {
      const text = action.text.trim();
      const others = parts(state).filter((pick) => pick.label !== OWN_WORDS);
      const picks = text ? [...others, ownPick(text)] : others;
      return refresh({ ...state, picks, draft: draftFor(picks) });
    }
    case 'clear':
      return refresh({ ...state, picks: [], draft: null });
    case 'offer': {
      const last = state.lines.at(-1);
      const busy = state.panel !== 'closed' || state.target !== null || answering(state);
      if (busy || last?.who !== 'family' || !isQuestion(last.text)) return state;
      return replyTo(state, last.id);
    }
    case 'reply':
      return replyTo(state, action.id);
    case 'show': {
      const next = { ...state, panel: action.panel, previous: null };
      if (action.panel !== 'guesses') return next;
      // One tap speaks a guess, so ones for an older line must never be on screen.
      const ready = !state.wanted && state.question === askingAbout(state);
      return ready ? next : { ...next, suggestions: [], wanted: true, more: false };
    }
    case 'fold':
      // An answer that was started is kept. Otherwise there is nothing to come back to.
      if (hasAnswer(state)) return { ...state, panel: 'closed' };
      return refresh({ ...state, panel: 'closed', target: null });
    case 'unfold':
      return { ...state, panel: state.target ? 'reply' : 'typing' };
    case 'newTalk':
      // Phrases still being turned into text belong to the old talk, and are dropped with it.
      return {
        ...START,
        settled: state.settled,
        previous: { ...state, pending: 0, live: [], problem: null, previous: null },
      };
    case 'undo': {
      if (!state.previous) return state;
      // Anything being said now carries on in the old talk.
      const { pending, live, settled, problem } = state;
      return { ...state.previous, pending, live, settled, problem };
    }
    case 'forget':
      return { ...state, previous: null };
    case 'composed':
      return { ...state, draft: { text: action.text, tone: sharedTone(state.picks) } };
    case 'edited': {
      const text = action.text.trim();
      // The user's own words replace the picks they came from.
      return refresh({
        ...state,
        picks: [],
        draft: text ? { text, tone: state.draft?.tone ?? 'neutral' } : null,
      });
    }
    case 'speak': {
      const { text, from } = action;
      // "Ek minute" only holds their place, and a quick "Haan" keeps an unfinished answer.
      const endsTurn = from === 'draft' || (from === 'answer' && !hasAnswer(state));
      const after = state.lines.at(-1)?.id ?? 0;
      return { ...state, speaking: { text, answered: state.heard, after, endsTurn }, problem: null };
    }
    case 'spoken': {
      if (!state.speaking?.endsTurn) return refresh({ ...state, speaking: null });
      const { text, answered } = state.speaking;
      const asked = state.target?.text ?? answered;
      const question: Line[] = asked ? [{ who: 'family', text: asked }] : [];
      const history = [...state.history, ...question, { who: 'user' as const, text }];
      const heard = state.heard.slice(answered.length).trim();
      const next = {
        ...START,
        pending: state.pending,
        live: state.live,
        settled: state.settled,
        history: history.slice(-MAX_HISTORY),
        heard,
        lines: addSpoken(state.lines, state.speaking).slice(-MAX_LINES),
      };
      return refresh(next);
    }
    case 'silenced':
      return refresh({ ...state, speaking: null, problem: action.problem });
    case 'problem':
      return { ...state, problem: action.problem };
    case 'ended': {
      // Stopping only pauses a talk. "New talk" is what clears it.
      const started =
        state.lines.length > 0 || state.pending || answering(state) || state.panel !== 'closed';
      return started ? state : { ...START, problem: state.problem, settled: state.settled };
    }
  }
}

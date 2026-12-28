import type { Line, Suggestion, Tone } from '@/lib/server/api';

export type Draft = { text: string; tone: Tone };
/** What went wrong. The screen has the words for it, in the user's language. */
export type Problem = 'offline' | 'failed' | 'missed' | 'nothingNew';

/** One line of the conversation on screen. */
type TalkLine = { id: number; who: Line['who']; text: string };

/** The line the user is replying to or, if it's their own, adding to. */
type Target = {
  id: number;
  who: Line['who'];
  text: string;
  /** The lines said just before it. For the user's own line, that line is the last of them. */
  before: Line[];
};

/** What covers the lower part of the screen. `reply` without a target is for a new topic. */
type Panel = 'closed' | 'reply' | 'guesses';

/** An answer being written. */
type Answer = Pick<TurnState, 'picks' | 'draft' | 'edited' | 'mood'>;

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
  /** True from the tap that starts a talk until End. */
  open: boolean;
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
  /** Every answer shown for this question, so "More" can offer new ones. */
  shown: Suggestion[];
  /** What the suggestions answer. It can be behind `heard` while the user is choosing. */
  question: string;
  /** True while new suggestions are needed. */
  wanted: boolean;
  /** True to replace the suggestions with different ones for the same question. */
  more: boolean;
  picks: Suggestion[];
  /** The sentence to speak. Null while nothing is picked, or while picks are being joined. */
  draft: Draft | null;
  /** True once the user has typed in the sentence. From then on nothing rewrites it. */
  edited: boolean;
  /** How the user wants it said. Null until they choose, so the answers' own tone is used. */
  mood: Tone | null;
  /** The answer that Clear removed, while it can still be brought back. */
  cleared: Answer | null;
  speaking: Speaking | null;
  problem: Problem | null;
  /** Phrases in a row that had no words in them. */
  unclear: number;
  /** Everything said, oldest first. */
  lines: TalkLine[];
  /** Null while no particular line is being answered. */
  target: Target | null;
  panel: Panel;
  /** The talk that just ended, while that can still be undone. */
  previous: TurnState | null;
};

export type TurnAction =
  | { type: 'phrase' }
  | { type: 'words'; id: number; text: string }
  | { type: 'heard'; id: number; text: string }
  | { type: 'missed'; id: number; problem: Problem | null }
  | { type: 'suggested'; heard: string; suggestions: Suggestion[] }
  | { type: 'suggestFailed'; problem: Problem }
  | { type: 'more' }
  | { type: 'retry' }
  | { type: 'toggle'; suggestion: Suggestion }
  | { type: 'composed'; text: string }
  | { type: 'edited'; text: string }
  | { type: 'mood'; mood: Tone }
  | { type: 'clear' }
  | { type: 'unclear' }
  | { type: 'offer' }
  | { type: 'reply'; id: number }
  | { type: 'show'; panel: Panel }
  | { type: 'fold' }
  | { type: 'unfold' }
  | { type: 'begin'; panel: Panel }
  | { type: 'end' }
  | { type: 'undo' }
  | { type: 'forget' }
  | { type: 'speak'; text: string; from: 'draft' | 'answer' | 'hold' }
  | { type: 'spoken' }
  | { type: 'silenced'; problem: Problem | null };

const NO_ANSWER: Answer = { picks: [], draft: null, edited: false, mood: null };

export const START: TurnState = {
  ...NO_ANSWER,
  open: false,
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
  cleared: null,
  speaking: null,
  problem: null,
  unclear: 0,
  lines: [],
  target: null,
  panel: 'closed',
  previous: null,
};

/** The reply sheet has room for this many. The rest can still come up under "More". */
export const MAX_ANSWERS = 6;

/**
 * Stands in for family when the user adds to their own line. The server suggests answers to what
 * family said last, and after "Mujhe paratha khana hai" this brings things to add to that.
 */
export const GO_ON = 'Achha theek hai. Iske saath aur kya chahiye, ya aur kya poochna hai?';

/** This many phrases in a row without words means the room is too loud, or the phone too far. */
const HARD_TO_HEAR = 3;

const MAX_LINES = 60;

// The server takes no more than this.
const MAX_HISTORY = 6;

/** Whether `list` has this answer. New suggestions are new objects, so compare what they say. */
export function includesAnswer(list: Suggestion[], answer: Suggestion) {
  return list.some((item) => item.text === answer.text);
}

/** The picks said one after another. They still mean what the user chose. */
export function joinPicks(picks: Suggestion[]) {
  return picks.map((pick) => pick.text).join(' ');
}

/** What needs an answer: the chosen line, or everything said since the last reply. */
export function askingAbout({ target, heard }: TurnState): string {
  return target ? (target.who === 'user' ? GO_ON : target.text) : heard;
}

/** Whether trying again would bring answers, rather than replace good ones. */
export function needsAnswers(state: TurnState) {
  const asking = askingAbout(state);
  const behind = state.suggestions.length === 0 || asking !== state.question;
  return asking !== '' && (state.more || behind);
}

export function hardToHear(state: TurnState) {
  return state.unclear >= HARD_TO_HEAR;
}

/** Whether family is speaking, or has said something since the user's last reply. */
export function hasNewTalk({ heard, live }: TurnState) {
  return heard !== '' || live.length > 0;
}

/** The user's last line, while it's recent enough that they may want to add to it. */
export function lastOwnLine({ lines }: TurnState) {
  return lines.slice(-3).findLast((line) => line.who === 'user');
}

/** Whether tapping this answer would take it out of the sentence again. */
export function isPicked({ edited, draft, picks }: TurnState, answer: Suggestion) {
  return edited ? !!draft?.text.includes(answer.text) : includesAnswer(picks, answer);
}

/** Adds an answer to a sentence the user has typed in, or takes it out, and leaves the rest. */
function toggleTyped(text: string, answer: string) {
  if (!text.includes(answer)) return `${text.trim()} ${answer}`.trim();
  return text.replace(answer, '').replace(/ {2,}/g, ' ').trim();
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
  const index = state.lines.findIndex((line) => line.id === id);
  if (index < 0) return state;
  const { text, who } = state.lines[index];
  const before = state.lines
    .slice(0, who === 'user' ? index + 1 : index)
    .slice(-MAX_HISTORY)
    .map((line): Line => ({ who: line.who, text: line.text }));
  const fresh = who === 'family' && state.question === text;
  return {
    ...state,
    ...NO_ANSWER,
    cleared: null,
    target: { id, who, text, before },
    panel: 'reply',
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

/** The tone for joined answers: the only mood among them, or neutral when moods differ. */
function sharedTone(picks: Suggestion[]): Tone {
  const moods = new Set(picks.map((pick) => pick.tone).filter((tone) => tone !== 'neutral'));
  return moods.size === 1 ? [...moods][0] : 'neutral';
}

/** How the sentence will sound. What the user chose always wins. */
export function toneOf({ mood, draft, picks }: Answer): Tone {
  return mood ?? draft?.tone ?? sharedTone(picks);
}

function draftFor(picks: Suggestion[], mood: Tone | null): Draft | null {
  return picks.length === 1 ? { text: picks[0].text, tone: mood ?? picks[0].tone } : null;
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
      return { ...state, live };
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
        unclear: 0,
      });
    case 'missed':
      return {
        ...settle(state, action.id),
        pending: state.pending - 1,
        problem: action.problem ?? state.problem,
        // Without a problem, it was sound with no words in it.
        unclear: action.problem ? state.unclear : state.unclear + 1,
      };
    case 'suggested':
      return {
        ...state,
        suggestions: action.suggestions,
        shown: state.more ? [...state.shown, ...action.suggestions] : action.suggestions,
        question: action.heard,
        wanted: false,
        more: false,
        problem: null,
      };
    case 'suggestFailed':
      return { ...state, wanted: false, problem: action.problem };
    case 'more':
      return { ...state, wanted: true, more: true };
    case 'retry':
      return { ...state, wanted: needsAnswers(state), problem: null };
    case 'toggle': {
      const { suggestion } = action;
      if (state.edited && state.draft) {
        const text = toggleTyped(state.draft.text, suggestion.text);
        return turnReducer(state, { type: 'edited', text });
      }
      const picks = includesAnswer(state.picks, suggestion)
        ? state.picks.filter((pick) => pick.text !== suggestion.text)
        : [...state.picks, suggestion];
      return refresh({ ...state, picks, draft: draftFor(picks, state.mood), cleared: null });
    }
    case 'clear': {
      const { picks, draft, edited, mood } = state;
      return refresh({ ...state, ...NO_ANSWER, cleared: { picks, draft, edited, mood } });
    }
    case 'unclear':
      return state.cleared ? { ...state, ...state.cleared, cleared: null } : state;
    case 'offer': {
      const last = state.lines.at(-1);
      const busy = state.panel !== 'closed' || state.target !== null || answering(state);
      if (busy || last?.who !== 'family' || !isQuestion(last.text)) return state;
      return replyTo(state, last.id);
    }
    case 'reply':
      return replyTo(state, action.id);
    case 'show': {
      const next = { ...state, panel: action.panel };
      if (action.panel !== 'guesses') return next;
      // One tap speaks a guess, so ones for an older line must never be on screen.
      const ready = !state.wanted && state.question === askingAbout(state);
      return ready ? next : { ...next, suggestions: [], wanted: true, more: false };
    }
    case 'fold':
      // An answer that was started is kept. Otherwise there is nothing to come back to.
      if (hasAnswer(state)) return { ...state, panel: 'closed' };
      return refresh({ ...state, panel: 'closed', target: null, mood: null });
    case 'unfold':
      return { ...state, panel: 'reply' };
    case 'begin':
      return { ...START, open: true, settled: state.settled, panel: action.panel };
    case 'end': {
      // Phrases still being turned into text belong to this talk, and are dropped with it.
      const over = { ...state, pending: 0, live: [], speaking: null, problem: null, unclear: 0 };
      const empty = state.lines.length === 0 && !hasAnswer(state);
      return { ...START, settled: state.settled, previous: empty ? null : over };
    }
    case 'undo':
      return state.previous ? { ...state.previous, settled: state.settled } : state;
    case 'forget':
      return { ...state, previous: null };
    case 'composed':
      return { ...state, draft: { text: action.text, tone: state.mood ?? sharedTone(state.picks) } };
    case 'edited': {
      const { text } = action;
      if (!text.trim()) {
        return refresh({ ...state, ...NO_ANSWER, mood: state.mood, cleared: null });
      }
      // The user's own words replace the picks they came from. Spaces stay, as they're still typing.
      const tone = toneOf(state);
      return { ...refresh({ ...state, picks: [], draft: { text, tone } }), edited: true, cleared: null };
    }
    case 'mood': {
      const { mood } = action;
      const { draft } = state;
      // The same draft keeps the clip that was already fetched for it.
      const same = !draft || draft.tone === mood;
      return { ...state, mood, draft: same ? draft : { ...draft, tone: mood } };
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
      // Nobody asked anything when the user adds to their own line.
      const asked = state.target?.who === 'user' ? '' : (state.target?.text ?? answered);
      const question: Line[] = asked ? [{ who: 'family', text: asked }] : [];
      const history = [...state.history, ...question, { who: 'user' as const, text }];
      const heard = state.heard.slice(answered.length).trim();
      const next = {
        ...START,
        open: state.open,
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
  }
}

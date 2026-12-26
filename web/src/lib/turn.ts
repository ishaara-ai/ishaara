import type { Line, Suggestion, Tone } from '@/lib/api';

export type Draft = { text: string; tone: Tone };
export type Problem = { message: string; fix?: 'settings' | 'retry' };

/** The line being spoken now. */
type Speaking = {
  text: string;
  /** What `heard` was at the tap. Anything after it belongs to the next turn. */
  answered: string;
  /** Whether the turn is over once it has been said. */
  endsTurn: boolean;
};

export type TurnState = {
  /** What family has said since the user's last reply. */
  heard: string;
  /** Phrases still being turned into text. */
  pending: number;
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
};

export type TurnAction =
  | { type: 'phrase' }
  | { type: 'heard'; text: string }
  | { type: 'missed'; problem: Problem | null }
  | { type: 'suggested'; heard: string; suggestions: Suggestion[] }
  | { type: 'suggestFailed'; message: string }
  | { type: 'more' }
  | { type: 'retry' }
  | { type: 'toggle'; suggestion: Suggestion }
  | { type: 'composed'; text: string }
  | { type: 'edited'; text: string }
  | { type: 'speak'; text: string; from: 'draft' | 'answer' | 'hold' }
  | { type: 'spoken' }
  | { type: 'silenced'; problem: Problem | null }
  | { type: 'problem'; problem: Problem | null }
  | { type: 'ended' };

export const START: TurnState = {
  heard: '',
  pending: 0,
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
};

// The server takes no more than this.
const MAX_HISTORY = 6;

/** Whether `list` has this answer. New suggestions are new objects, so compare what they say. */
export function includesAnswer(list: Suggestion[], answer: Suggestion) {
  return list.some((item) => item.text === answer.text);
}

function hasAnswer(state: TurnState) {
  return state.picks.length > 0 || state.draft !== null;
}

/** Suggestions never change under the user's finger once they've started an answer. */
function answering(state: TurnState) {
  return hasAnswer(state) || state.speaking !== null;
}

/** Asks for new suggestions if family has said more since the last ones. */
function refresh(state: TurnState): TurnState {
  const behind = state.heard !== '' && state.heard !== state.question;
  if (answering(state)) return { ...state, wanted: state.wanted && state.more && !behind };
  if (!behind) return state;
  return { ...state, wanted: true, more: false };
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
    case 'heard':
      return refresh({
        ...state,
        pending: state.pending - 1,
        heard: `${state.heard} ${action.text}`.trim(),
        problem: null,
      });
    case 'missed':
      return { ...state, pending: state.pending - 1, problem: action.problem ?? state.problem };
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
      const picks = includesAnswer(state.picks, suggestion)
        ? state.picks.filter((pick) => pick.text !== suggestion.text)
        : [...state.picks, suggestion];
      return refresh({ ...state, picks, draft: draftFor(picks) });
    }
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
      return { ...state, speaking: { text, answered: state.heard, endsTurn }, problem: null };
    }
    case 'spoken': {
      if (!state.speaking?.endsTurn) return refresh({ ...state, speaking: null });
      const { text, answered } = state.speaking;
      const question: Line[] = answered ? [{ who: 'family', text: answered }] : [];
      const history = [...state.history, ...question, { who: 'user' as const, text }];
      const heard = state.heard.slice(answered.length).trim();
      const next = { ...START, pending: state.pending, history: history.slice(-MAX_HISTORY), heard };
      return refresh(next);
    }
    case 'silenced':
      return refresh({ ...state, speaking: null, problem: action.problem });
    case 'problem':
      return { ...state, problem: action.problem };
    case 'ended': {
      const unfinished = state.heard || state.pending || answering(state);
      return unfinished ? state : { ...START, problem: state.problem };
    }
  }
}

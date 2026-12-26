import { Tile } from '@/components/tile';
import type { Suggestion } from '@/lib/api';
import { includesAnswer, type TurnState } from '@/lib/turn';

type AnswerGridProps = {
  state: TurnState;
  onToggle: (suggestion: Suggestion) => void;
  onMore: () => void;
};

/** The suggested answers as short labels. Any number can be picked. */
export function AnswerGrid({ state, onToggle, onMore }: AnswerGridProps) {
  const { heard, suggestions, picks, wanted, speaking } = state;
  // Picks from before "More" stay on screen, so they can still be taken back.
  const earlier = picks.filter((pick) => !includesAnswer(suggestions, pick));
  const answers = [...earlier, ...suggestions];
  const title = wanted ? 'Finding answers…' : answers.length > 0 ? 'Tap your answer' : '';

  // Typing without a question needs no answers.
  if (!heard && !title) return null;

  return (
    <section className="shrink-0">
      <h2 className="mb-2 min-h-5 text-[15px] leading-5 font-medium text-ink-soft">{title}</h2>
      {/* Room for two rows, so the buttons below don't jump when the answers arrive. */}
      <div className="grid min-h-30 auto-rows-min grid-cols-3 gap-2">
        {answers.map((item) => {
          const picked = includesAnswer(picks, item);
          return (
            <Tile
              key={item.text}
              label={`${item.label}. ${item.text}`}
              kind={picked ? 'picked' : 'plain'}
              pressed={picked}
              disabled={speaking !== null}
              onClick={() => onToggle(item)}>
              {item.label}
            </Tile>
          );
        })}
        {answers.length > 0 && (
          <Tile
            label="More answers"
            kind="quiet"
            disabled={wanted || speaking !== null}
            onClick={onMore}>
            More
          </Tile>
        )}
      </div>
    </section>
  );
}

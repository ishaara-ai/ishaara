import { Tile } from '@/components/tile';
import { PHRASES, type Phrase } from '@/lib/phrases';

type PhraseRowProps = { disabled: boolean; onPick: (phrase: Phrase) => void };

/** Lines that are spoken as soon as they're tapped. */
export function PhraseRow({ disabled, onPick }: PhraseRowProps) {
  return (
    <div className="grid shrink-0 grid-cols-3 gap-2">
      {PHRASES.map((phrase) => (
        <Tile
          key={phrase.label}
          label={`Say ${phrase.label} now`}
          disabled={disabled}
          onClick={() => onPick(phrase)}>
          {phrase.label}
        </Tile>
      ))}
    </div>
  );
}

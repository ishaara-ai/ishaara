import { Button } from '@/components/ui/button';
import { ChevronIcon, WaveIcon } from '@/components/ui/icons';
import { useWords } from '@/hooks/use-stored';
import type { Tone } from '@/lib/server/api';

const MOODS: Tone[] = ['neutral', 'warm', 'joking', 'sad', 'tired', 'annoyed', 'urgent'];

type MoodChipProps = {
  /** Null while it isn't worked out yet. */
  mood: Tone | null;
  open: boolean;
  onToggle: () => void;
};

/** Shows how the sentence will sound. That's worked out by itself, and a tap changes it. */
export function MoodChip({ mood, open, onToggle }: MoodChipProps) {
  const words = useWords();
  const name = words[mood ?? 'auto'];
  return (
    <Button
      kind="bare"
      aria-label={`${words.howToSay}: ${name}`}
      aria-expanded={open}
      onClick={onToggle}
      className="flex min-h-12 shrink-0 items-center gap-2 self-center rounded-full px-4 text-lg short:min-h-11 short:text-[17px]">
      <WaveIcon className="size-5 text-voice" />
      {name}
      <ChevronIcon up={!open} className="size-5 text-text-2" />
    </Button>
  );
}

type MoodListProps = { mood: Tone | null; onChoose: (mood: Tone | null) => void };

/** Every mood. "Automatic" goes back to working it out. */
export function MoodList({ mood, onChoose }: MoodListProps) {
  const words = useWords();
  return (
    <div role="group" aria-label={words.howToSay} className="grid shrink-0 grid-cols-3 gap-2.5 short:gap-2">
      {[null, ...MOODS].map((item) => (
        <Button
          key={item ?? 'auto'}
          kind={item === mood ? 'picked' : 'plain'}
          aria-pressed={item === mood}
          onClick={() => onChoose(item)}
          className={`min-h-14 rounded-full px-1.5 text-lg short:min-h-12.5 short:px-1 short:text-base ${item ? '' : 'col-span-2'}`}>
          {words[item ?? 'auto']}
        </Button>
      ))}
    </div>
  );
}

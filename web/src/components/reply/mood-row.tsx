import { Button } from '@/components/ui/button';
import { useWords } from '@/hooks/use-stored';
import type { Tone } from '@/lib/server/api';

const MOODS = ['warm', 'joking', 'tired', 'annoyed'] as const;

type MoodRowProps = { tone: Tone; onChoose: (tone: Tone) => void };

/** How the sentence will sound. Tapping the marked mood again makes it neutral. */
export function MoodRow({ tone, onChoose }: MoodRowProps) {
  const words = useWords();
  return (
    <div role="group" aria-label={words.howToSay} className="flex shrink-0 flex-wrap gap-2 short:gap-1.5">
      {MOODS.map((mood) => (
        <Button
          key={mood}
          kind={tone === mood ? 'picked' : 'bare'}
          aria-pressed={tone === mood}
          onClick={() => onChoose(tone === mood ? 'neutral' : mood)}
          className={`min-h-12 flex-auto rounded-full px-2 text-[17px] short:min-h-11 short:px-1.5 short:text-base ${tone === mood ? '' : 'ring-2 ring-surface ring-inset'}`}>
          {words[mood]}
        </Button>
      ))}
    </div>
  );
}

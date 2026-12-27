import { Step } from '@/components/start/start';
import { Button } from '@/components/ui/button';
import { saveProfile, useWords } from '@/hooks/use-stored';
import type { Profile } from '@/lib/profile/profile';

const MAX_NAME = 40;

type NameStepProps = { profile: Profile; onBack: () => void; onNext: () => void };

export function NameStep({ profile, onBack, onNext }: NameStepProps) {
  const words = useWords();
  const named = profile.name.trim() !== '';
  return (
    <Step number={2} title={words.askName} onBack={onBack}>
      {/* The button is right under the name, where the keyboard can't cover it. */}
      <form
        className="mt-6.5 flex flex-col gap-4 short:mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!named) return;
          saveProfile({ name: profile.name.trim() });
          onNext();
        }}>
        <input
          aria-label={words.yourName}
          placeholder={words.yourName}
          autoComplete="given-name"
          enterKeyHint="next"
          maxLength={MAX_NAME}
          value={profile.name}
          onChange={(event) => saveProfile({ name: event.target.value })}
          className="h-22 w-full rounded-[28px] border-2 border-text bg-bg px-5.5 text-[32px] font-semibold outline-none placeholder:text-text-2 short:h-18 short:text-[26px]"
        />
        <Button
          kind="main"
          type="submit"
          disabled={!named}
          className="min-h-18 rounded-full text-[22px] short:min-h-15">
          {words.next}
        </Button>
      </form>
    </Step>
  );
}

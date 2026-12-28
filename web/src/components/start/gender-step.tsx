import { useState } from 'react';

import { Face } from '@/components/start/face';
import { Step } from '@/components/start/start';
import { Button } from '@/components/ui/button';
import { WaveIcon } from '@/components/ui/icons';
import { useSpeaker } from '@/hooks/use-speaker';
import { saveProfile, useWords } from '@/hooks/use-stored';
import type { Voice } from '@/lib/server/api';
import type { Gender, Profile } from '@/lib/profile/profile';
import type { Draft } from '@/lib/talk/turn';

type GenderStepProps = { profile: Profile; onBack: () => void; onNext: () => void };

/** Picks the voice. "Other" asks for the voice itself. Choosing one plays it. */
export function GenderStep({ profile, onBack, onNext }: GenderStepProps) {
  const { language, name, gender, voice } = profile;
  const words = useWords();
  const speaker = useSpeaker(null, false, voice ?? 'male');
  const [failed, setFailed] = useState(false);
  // In Hindi for every language, since that's what the voice speaks for now.
  const sample = language === 'hi' ? `नमस्ते, मैं ${name}।` : `Namaste, main ${name}.`;

  function hear(as: Voice) {
    setFailed(false);
    const line: Draft = { text: sample, mood: 'neutral', tone: 'neutral', heard: '' };
    speaker.speakDraft(line, as).catch(() => setFailed(true));
  }

  function choose(choice: Gender, as: Voice | null) {
    saveProfile({ gender: choice, voice: as });
    if (as) hear(as);
    else speaker.stop();
  }

  function leave(go: () => void) {
    speaker.stop();
    go();
  }

  const face = (choice: Voice) => (
    <Button
      kind={gender === choice ? 'picked' : 'plain'}
      aria-pressed={gender === choice}
      onClick={() => choose(choice, choice)}
      className="flex min-h-48 flex-col items-center justify-between rounded-[32px] px-3 pt-4 pb-3 text-[26px] font-semibold short:min-h-29 short:py-2 short:text-[22px]">
      <Face of={choice} />
      {words[choice]}
    </Button>
  );
  const depth = (as: Voice, label: string) => (
    <Button
      kind={voice === as ? 'picked' : 'plain'}
      aria-pressed={voice === as}
      onClick={() => choose('other', as)}
      className="min-h-14 flex-1 rounded-full px-2 py-1 text-lg font-semibold">
      {label}
    </Button>
  );

  return (
    <Step number={3} title={words.askGender} hint={words.whyGender} onBack={() => leave(onBack)}>
      <div className="mt-5 grid grid-cols-2 gap-3 short:mt-3">
        {face('female')}
        {face('male')}
      </div>
      <Button
        kind={gender === 'other' ? 'picked' : 'plain'}
        aria-pressed={gender === 'other'}
        onClick={() => gender !== 'other' && choose('other', null)}
        className="mt-3 min-h-16 shrink-0 rounded-full text-[22px] font-semibold short:mt-2 short:min-h-13.5">
        {words.other}
      </Button>
      {gender === 'other' && (
        <div className="fade-in mt-2.5 flex shrink-0 gap-2.5">
          {depth('female', words.lighter)}
          {depth('male', words.deeper)}
        </div>
      )}
      {voice && (
        <button
          type="button"
          onClick={() => hear(voice)}
          className="press fade-in mt-3.5 flex min-h-21 shrink-0 touch-manipulation items-center gap-4 text-left short:mt-2 short:min-h-17">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-voice text-ink short:size-13">
            <WaveIcon />
          </span>
          <span className="min-w-0 text-lg leading-[26px] text-text-2">
            <span role="status" className={failed ? '' : 'short:hidden'}>{failed ? words.failed : words.hearVoice}</span>
            <b className="line-clamp-2 text-[22px] leading-[30px] font-semibold text-text">{sample}</b>
          </span>
        </button>
      )}
      <p className="mt-auto pt-3 text-center text-base leading-6 text-text-2 short:pt-1 short:text-sm short:leading-5">
        {words.aiVoice}
      </p>
      <Button
        kind="main"
        disabled={!voice}
        onClick={() => leave(onNext)}
        className="sticky bottom-4 mt-3 min-h-18 shrink-0 shadow-[0_0_0_10px_var(--color-bg)] rounded-full text-[22px] short:mt-2 short:min-h-15">
        {words.next}
      </Button>
    </Step>
  );
}

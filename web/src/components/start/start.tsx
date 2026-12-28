import { useState, type ReactNode } from 'react';

import { GenderStep } from '@/components/start/gender-step';
import { LanguageStep } from '@/components/start/language-step';
import { NameStep } from '@/components/start/name-step';
import { BackIcon } from '@/components/ui/icons';
import { useWords } from '@/hooks/use-stored';
import type { Profile } from '@/lib/profile/profile';

const STEPS = ['language', 'name', 'gender'] as const;

type StartProps = { profile: Profile; onDone: () => void };

/** Three questions, one at a time. Language comes first, so the others are in that language. */
export function Start({ profile, onDone }: StartProps) {
  const [step, setStep] = useState<(typeof STEPS)[number]>('language');

  if (step === 'language') {
    return <LanguageStep profile={profile} onNext={() => setStep('name')} />;
  }
  if (step === 'name') {
    return (
      <NameStep
        profile={profile}
        onBack={() => setStep('language')}
        onNext={() => setStep('gender')}
      />
    );
  }
  return <GenderStep profile={profile} onBack={() => setStep('name')} onNext={onDone} />;
}

export const HEADING =
  'text-[26px] leading-[1.26] font-semibold tracking-tight text-balance lang-en:text-[32px] short:text-[26px]';

type StepProps = {
  number: number;
  title: string;
  hint?: string;
  onBack: () => void;
  children: ReactNode;
};

/** The frame around the second and third question. */
export function Step({ number, title, hint, onBack, children }: StepProps) {
  const words = useWords();
  return (
    <main className="h-(--app-height) overflow-y-auto">
      <div className="fade-in mx-auto flex min-h-full max-w-md flex-col px-5 pt-[max(1.125rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] short:pt-2.5 short:pb-4">
        <div className="flex shrink-0 items-center justify-between">
          <button
            type="button"
            aria-label={words.back}
            onClick={onBack}
            className="press -ml-2 grid size-13 touch-manipulation place-items-center">
            <BackIcon />
          </button>
          <div role="img" aria-label={`${number} / ${STEPS.length}`} className="flex gap-2">
            {STEPS.map((step, index) => (
              <span
                key={step}
                className={`h-3 rounded-full ${index + 1 === number ? 'w-8.5 bg-text' : `w-3 ${index + 1 < number ? 'bg-text-3' : 'bg-surface-high'}`}`}
              />
            ))}
          </div>
          <span className="w-11" />
        </div>
        <h1 className={`mt-4.5 max-w-85 short:mt-2 ${HEADING}`}>{title}</h1>
        {hint && <p className="mt-2 text-lg leading-7 text-text-2 short:mt-1">{hint}</p>}
        {children}
      </div>
    </main>
  );
}

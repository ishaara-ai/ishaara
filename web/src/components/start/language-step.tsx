import { HEADING } from '@/components/start/start';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { saveProfile, useWords } from '@/hooks/use-stored';
import type { Profile } from '@/lib/profile/profile';
import { LANGUAGES } from '@/lib/profile/words';

/** Choosing one changes every text in the app at once. */
export function LanguageStep({ profile, onNext }: { profile: Profile; onNext: () => void }) {
  const words = useWords();
  return (
    <main className="mx-auto flex h-(--app-height) max-w-md flex-col px-5 pt-[max(1.125rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] short:pt-2.5 short:pb-4">
      <Logo />
      <h1 className={`mt-3 short:mt-2 ${HEADING}`}>{words.chooseLanguage}</h1>
      <p className="mt-1 text-lg leading-[27px] text-text-2">{words.anyLanguage}</p>
      <div className="-mx-2 my-3 min-h-0 flex-1 overflow-y-auto p-2">
        <div className="grid grid-cols-2 gap-2">
          {LANGUAGES.map(({ code, own, english }) => {
            const chosen = profile.language === code;
            return (
              <Button
                key={code}
                kind={chosen ? 'picked' : 'plain'}
                lang={code}
                aria-pressed={chosen}
                onClick={() => saveProfile({ language: code })}
                className={`rounded-3xl px-4.5 text-left text-[22px] leading-[30px] font-semibold ${code === 'en' ? 'col-span-2 min-h-15' : 'min-h-18.5'}`}>
                {own}
                {own !== english && (
                  <span
                    lang="en"
                    className={`block text-lg leading-[22px] font-medium ${chosen ? '' : 'text-text-1'}`}>
                    {english}
                  </span>
                )}
              </Button>
            );
          })}
        </div>
      </div>
      <Button kind="main" onClick={onNext} className="min-h-18 shrink-0 rounded-full text-[22px] short:min-h-15">
        {words.next}
      </Button>
    </main>
  );
}

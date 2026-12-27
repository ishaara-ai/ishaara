import { useEffect, useState } from 'react';

import { Sky } from '@/components/home/sky';
import { ChatIcon, SettingsIcon, WaveIcon } from '@/components/ui/icons';
import { Notice } from '@/components/ui/notice';
import type { Conversation } from '@/hooks/use-conversation';
import { useTalkTime, useWords } from '@/hooks/use-stored';
import { minutesOn, partOfDay, type Profile } from '@/lib/profile/profile';

/** The time now, checked again when the user comes back to the page. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return now;
}

type HomeProps = { profile: Profile; conversation: Conversation; onChange: () => void };

/** Only two things to do from here: listen, or say something. */
export function Home({ profile, conversation, onChange }: HomeProps) {
  const { state, begin, undoEnd } = conversation;
  const words = useWords();
  const now = useNow();
  const part = partOfDay(now);
  const minutes = minutesOn(useTalkTime(), now);
  const minutesText =
    profile.language === 'en' && minutes === 1 ? 'minute of conversation today' : words.minutesToday;

  return (
    <main className="relative flex h-(--app-height) flex-col overflow-x-hidden overflow-y-auto">
      <Sky part={part} />
      <button
        type="button"
        aria-label={words.changeDetails}
        onClick={onChange}
        className="press absolute top-[max(0.875rem,env(safe-area-inset-top))] right-4 grid size-13 touch-manipulation place-items-center rounded-full bg-surface">
        <SettingsIcon />
      </button>
      {state.previous && (
        <div className="absolute inset-x-0 top-[max(4.5rem,env(safe-area-inset-top))] mx-auto max-w-md">
          <Notice
            role="status"
            title={words.talkEnded}
            action={{ label: words.undo, onClick: undoEnd }}
          />
        </div>
      )}
      <div className="fade-in relative mx-auto flex w-full max-w-md flex-1 shrink-0 flex-col px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] wide:flex-none short:pb-4">
        <h1 className="mx-1 text-[32px] leading-[1.21] font-semibold tracking-tight lang-en:text-[42px] short:text-[30px]">
          <span className="block">{words[part]},</span>
          <span className="line-clamp-2 break-words">{profile.name}</span>
        </h1>
        <p className="mx-1 mt-1.5 text-[22px] leading-[30px] text-text-1 short:mt-0.5 short:text-lg">
          {words.ready}
        </p>
        {minutes > 0 && (
          <p className="mx-1 mt-3.5 flex items-center gap-3.5 short:mt-1">
            <span className="text-[42px] leading-14 font-semibold tracking-tight short:text-[32px] short:leading-11">
              {minutes}
            </span>
            <span className="max-w-48 text-lg leading-[26px] font-medium text-text-1 short:max-w-none">
              {minutesText}
            </span>
          </p>
        )}
        <div className="mt-auto flex flex-col gap-3 pt-6 short:gap-2.5 short:pt-3">
          <button
            type="button"
            onClick={() => begin('closed')}
            className="press flex min-h-33 touch-manipulation items-center justify-between gap-3 rounded-[36px] bg-listen px-6 py-2.5 text-left text-[26px] leading-[1.26] font-semibold text-ink lang-en:text-[32px] short:min-h-25 short:text-[26px]">
            <span>
              {words.tapToListen}
              <span className="mt-0.5 block text-lg leading-[26px] font-medium">
                {words.joinTalk}
              </span>
            </span>
            <WaveIcon className="size-13" />
          </button>
          <button
            type="button"
            onClick={() => begin('reply')}
            className="press flex min-h-23 touch-manipulation items-center justify-between gap-3 rounded-[36px] bg-surface px-6 py-2 text-left text-[26px] leading-[1.26] font-semibold short:min-h-18 short:text-[22px]">
            {words.saySomething}
            <ChatIcon className="size-10.5 text-voice" />
          </button>
        </div>
      </div>
    </main>
  );
}

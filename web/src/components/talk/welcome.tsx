import Image from 'next/image';
import { useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { MicIcon } from '@/components/ui/icons';
import { Notice } from '@/components/ui/notice';
import type { Conversation } from '@/hooks/use-conversation';

const never = () => () => {};

/** False until the page's code has loaded. A tap before then would be lost. */
function useReady() {
  return useSyncExternalStore(
    never,
    () => true,
    () => false
  );
}

/** Before a conversation. Browsers only turn the mic on after a tap. */
export function Welcome({ conversation }: { conversation: Conversation }) {
  const { state, dispatch, toggleListening } = conversation;
  const ready = useReady();

  return (
    <main className="h-(--app-height) overflow-y-auto bg-talk-bg text-talk-latest">
      <div className="mx-auto flex min-h-full max-w-md flex-col px-6 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))] wide:justify-center">
        <Image src="/ishaara-logo.svg" alt="ishaara" width={210} height={60} priority unoptimized />
        <h1 className="mt-auto pt-10 text-[42px] leading-[51px] font-semibold wide:mt-0">
          <span className="block">Read the talk.</span> <span className="block">Tap to reply.</span>
        </h1>
        <p className="mt-4 text-2xl leading-[34px] text-talk-older-1">
          Your family talks. You see the words here, and the phone says your answer.
        </p>
        <div className="mt-10 flex flex-col gap-3">
          {state.problem && (
            <div className="-mx-3.5">
              <Notice
                problem={state.problem}
                onRetry={() => dispatch({ type: 'retry' })}
              />
            </div>
          )}
          <Button
            kind="light"
            disabled={!ready}
            onClick={toggleListening}
            className="flex min-h-22 items-center justify-center gap-3 rounded-3xl text-[28px]">
            <MicIcon className="size-9" />
            Start listening
          </Button>
          <Button
            kind="outline"
            disabled={!ready}
            onClick={() => dispatch({ type: 'show', panel: 'typing' })}
            className="min-h-17 rounded-3xl text-[22px]">
            Type something to say
          </Button>
        </div>
        <p className="mt-5 text-center text-base leading-6 text-talk-older-2">
          The voice is made by AI. Not for emergencies.
        </p>
      </div>
    </main>
  );
}

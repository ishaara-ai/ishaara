import { useEffect } from 'react';

import { SpeakingBar, WaitingBar } from '@/components/reply/bottom-bar';
import { GuessSheet } from '@/components/reply/guess-sheet';
import { ReplySheet } from '@/components/reply/reply-sheet';
import { StatusBar } from '@/components/talk/status-bar';
import { TalkLines } from '@/components/talk/talk-lines';
import { TalkNotice } from '@/components/talk/talk-notice';
import { Button } from '@/components/ui/button';
import { HandIcon, PlusIcon } from '@/components/ui/icons';
import type { Conversation } from '@/hooks/use-conversation';
import { useOnline } from '@/hooks/use-online';
import { saveTalkTime, useWords } from '@/hooks/use-stored';
import { hasAnswer, joinPicks, lastOwnLine } from '@/lib/talk/turn';

const SAVE_EVERY_MS = 10_000;

/** Counts the time on this screen. It's saved often, in case the page is closed without End. */
function useTalkClock() {
  useEffect(() => {
    let from = Date.now();
    const save = () => {
      const now = Date.now();
      saveTalkTime((now - from) / 1000);
      from = now;
    };
    // Time with the page in the background isn't time in conversation.
    const onChange = () => {
      if (document.hidden) save();
      else from = Date.now();
    };
    const timer = setInterval(() => !document.hidden && save(), SAVE_EVERY_MS);
    document.addEventListener('visibilitychange', onChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onChange);
      save();
    };
  }, []);
}

/** The talk fills the screen. The user's side opens over the lower part, or beside it when wide. */
export function TalkScreen({ conversation }: { conversation: Conversation }) {
  const { state, mic, dispatch } = conversation;
  const { speaking, panel } = state;
  const online = useOnline();
  useTalkClock();
  // A line that only holds the user's place leaves their sheet open.
  const reading = speaking !== null && (speaking.endsTurn || panel === 'closed');
  const covered = !reading && panel !== 'closed';

  return (
    <main className="flex h-(--app-height) flex-col overflow-hidden wide:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden wide:mx-auto wide:max-w-3xl">
        <StatusBar mic={mic} online={online} onEnd={conversation.end} />
        <TalkNotice conversation={conversation} online={online} />
        <TalkLines
          state={state}
          listening={mic === 'on' && online}
          calm={covered}
          onReply={(id) => dispatch({ type: 'reply', id })}
        />
      </div>
      {reading ? (
        <SpeakingBar text={speaking.text} onStop={conversation.stopSpeaking} />
      ) : panel === 'reply' ? (
        <ReplySheet conversation={conversation} />
      ) : panel === 'guesses' ? (
        <GuessSheet conversation={conversation} />
      ) : hasAnswer(state) ? (
        <WaitingBar
          text={state.draft?.text ?? joinPicks(state.picks)}
          onOpen={() => dispatch({ type: 'unfold' })}
        />
      ) : (
        <Idle conversation={conversation} />
      )}
    </main>
  );
}

const PILL =
  'flex min-h-18 min-w-0 items-center gap-1.5 rounded-full px-3.5 text-left text-[22px] leading-[26px] font-semibold short:min-h-15.5 short:text-lg short:leading-[22px]';

/** Nothing being written: the user can add to what they just said, or join in. */
function Idle({ conversation }: { conversation: Conversation }) {
  const { state, quiet, interrupt, dispatch } = conversation;
  const words = useWords();
  const own = lastOwnLine(state);
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-2 pb-[max(1.75rem,env(safe-area-inset-bottom))] wide:w-[440px] wide:self-end short:pb-4">
      {own ? (
        <Button
          kind="plain"
          onClick={() => dispatch({ type: 'reply', id: own.id })}
          className={`fade-in ${PILL}`}>
          <PlusIcon className="size-6.5 text-voice" />
          {words.sayMore}
        </Button>
      ) : (
        <span />
      )}
      <Button kind="plain" onClick={interrupt} className={PILL}>
        {!quiet && <HandIcon className="size-7 text-voice" />}
        {quiet ? words.saySomething : words.oneMinute}
      </Button>
    </div>
  );
}

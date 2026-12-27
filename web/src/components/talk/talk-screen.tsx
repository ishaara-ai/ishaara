'use client';

import { useEffect } from 'react';

import { SpeakingBar, WaitingBar } from '@/components/reply/bottom-bar';
import { Button } from '@/components/ui/button';
import { GuessSheet } from '@/components/reply/guess-sheet';
import { HandIcon, PlusIcon } from '@/components/ui/icons';
import { Notice, UndoNotice } from '@/components/ui/notice';
import { ReplySheet } from '@/components/reply/reply-sheet';
import { StatusBar } from '@/components/talk/status-bar';
import { TalkLines } from '@/components/talk/talk-lines';
import { TypeSheet } from '@/components/reply/type-sheet';
import { Welcome } from '@/components/talk/welcome';
import { useConversation, type Conversation } from '@/hooks/use-conversation';
import { hasAnswer, joinPicks } from '@/lib/talk/turn';

/** Keeps the page as tall as what's visible, so an iPhone keyboard doesn't cover the sheet. */
function useVisibleHeight() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      // Zooming in also changes the height, and shouldn't squash the page.
      if (view.scale > 1.01) return;
      document.documentElement.style.setProperty('--app-height', `${view.height}px`);
      window.scrollTo(0, 0);
    };
    fit();
    view.addEventListener('resize', fit);
    return () => view.removeEventListener('resize', fit);
  }, []);
}

export function TalkScreen() {
  const conversation = useConversation();
  useVisibleHeight();
  const { lines, pending, panel, speaking, draft, previous } = conversation.state;
  const started =
    conversation.listening ||
    lines.length > 0 ||
    pending > 0 ||
    panel !== 'closed' ||
    speaking !== null ||
    draft !== null ||
    // The mic may still be starting, and Undo has to stay in reach.
    previous !== null;

  return started ? <Talk conversation={conversation} /> : <Welcome conversation={conversation} />;
}

type TalkProps = { conversation: Conversation };

/** The talk fills the screen. The user's side opens over the lower part, or beside it when wide. */
function Talk({ conversation }: TalkProps) {
  const { state, listening, dispatch } = conversation;
  const { speaking, panel, problem, previous } = state;
  // A line that only holds the user's place leaves their sheet open.
  const reading = speaking !== null && (speaking.endsTurn || panel === 'closed');
  const open = !reading && panel !== 'closed';

  return (
    <main className="flex h-(--app-height) flex-col overflow-hidden bg-talk-bg text-talk-latest wide:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col wide:mx-auto wide:max-w-3xl">
        <StatusBar
          listening={listening}
          speaking={speaking !== null}
          onToggle={conversation.toggleListening}
        />
        <TalkLines
          state={state}
          listening={listening}
          calm={open}
          onReply={(id) => dispatch({ type: 'reply', id })}
        />
        {problem && <Notice problem={problem} onRetry={() => dispatch({ type: 'retry' })} />}
        {previous && (
          <UndoNotice message="New talk started" onUndo={() => dispatch({ type: 'undo' })} />
        )}
      </div>
      {reading ? (
        <SpeakingBar text={speaking.text} onStop={conversation.stopSpeaking} />
      ) : panel === 'reply' ? (
        <ReplySheet conversation={conversation} />
      ) : panel === 'guesses' ? (
        <GuessSheet conversation={conversation} />
      ) : panel === 'typing' || panel === 'editing' ? (
        <TypeSheet key={panel} conversation={conversation} />
      ) : hasAnswer(state) ? (
        <div className="flex shrink-0 flex-col wide:self-end">
          <NewTalkButton onClick={conversation.newTalk} className="mb-3 ml-6 self-start" />
          <WaitingBar
            text={state.draft?.text ?? joinPicks(state.picks)}
            onOpen={() => dispatch({ type: 'unfold' })}
          />
        </div>
      ) : (
        <Idle conversation={conversation} />
      )}
    </main>
  );
}

function NewTalkButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <Button
      kind="outline"
      onClick={onClick}
      className={`flex min-h-15 items-center gap-2 rounded-full pr-6 pl-4.5 text-[19px] ${className}`}>
      <PlusIcon className="size-6" />
      New talk
    </Button>
  );
}

function Idle({ conversation: { state, newTalk, interrupt } }: TalkProps) {
  return (
    <div className="flex shrink-0 items-center justify-between pt-2 pb-[max(2.25rem,env(safe-area-inset-bottom))] pl-6 wide:self-end">
      {state.lines.length > 0 ? <NewTalkButton onClick={newTalk} /> : <span />}
      <button
        type="button"
        aria-label="Say something"
        onClick={interrupt}
        className="grid size-23 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-l-full border-2 border-r-0 border-talk-older-3 bg-talk-raised active:opacity-75">
        <HandIcon className="size-11" />
      </button>
    </div>
  );
}

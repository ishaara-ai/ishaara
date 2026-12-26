'use client';

import { useState, useSyncExternalStore } from 'react';

import { AnswerGrid } from '@/components/answer-grid';
import { HeardCard } from '@/components/heard-card';
import { ListenBar } from '@/components/listen-bar';
import { MicButton } from '@/components/mic-button';
import { Notice } from '@/components/notice';
import { PhraseRow } from '@/components/phrase-row';
import { SentenceCard } from '@/components/sentence-card';
import { Tile } from '@/components/tile';
import { Waveform } from '@/components/waveform';
import { useConversation, type Conversation } from '@/hooks/use-conversation';

export function TalkScreen() {
  const conversation = useConversation();
  const [editing, setEditing] = useState(false);
  const { heard, history, draft } = conversation.state;
  const started = heard !== '' || history.length > 0 || draft !== null || editing;

  return started ? (
    <Talk conversation={conversation} editing={editing} onEditing={setEditing} />
  ) : (
    <Welcome conversation={conversation} onType={() => setEditing(true)} />
  );
}

const never = () => () => {};

/** False until the page's code has loaded. A tap before then would be lost. */
function useReady() {
  return useSyncExternalStore(
    never,
    () => true,
    () => false
  );
}

/** Before anyone has said anything. */
function Welcome({ conversation, onType }: { conversation: Conversation; onType: () => void }) {
  const { state, listening } = conversation;
  const { speaking, problem, pending } = state;
  const ready = useReady();
  const disabled = !ready || speaking !== null;

  return (
    <main className="h-dvh overflow-y-auto bg-indigo bg-dusk">
      <div className="mx-auto flex min-h-full max-w-xl flex-col p-4 wide:max-w-2xl wide:justify-center wide:py-10">
        <p className="px-2 text-xl font-medium text-indigo">Ishaara</p>
        <h1 aria-live="polite" className="mt-6 px-2 text-4xl leading-tight">
          {speaking?.text ??
            (!ready
              ? 'One moment'
              : pending > 0
                ? 'Writing it down'
                : listening
                  ? 'Listening'
                  : 'Ready to listen')}
        </h1>

        <div className="mt-10 flex items-center gap-2 wide:mt-14">
          <Waveform side="left" className="h-21" />
          <MicButton
            listening={listening}
            disabled={disabled}
            onClick={conversation.toggleListening}
          />
          <Waveform side="right" className="h-21" />
        </div>
        <p className="mt-4 text-center text-lg font-medium">
          {listening ? 'Tap to stop' : 'Tap to start a conversation'}
        </p>

        <div className="mt-auto flex flex-col gap-2 pt-6 wide:mt-14">
          {problem && <Notice problem={problem} onRetry={conversation.retry} />}
          <PhraseRow disabled={disabled} onPick={conversation.speakPhrase} />
          <Tile disabled={disabled} onClick={onType}>
            Type something to say
          </Tile>
        </div>
      </div>
    </main>
  );
}

type TalkProps = {
  conversation: Conversation;
  editing: boolean;
  onEditing: (editing: boolean) => void;
};

/** One column on phones and tablets. On wide screens, what they say is beside the reply. */
function Talk({ conversation, editing, onEditing }: TalkProps) {
  const { state, joining, listening } = conversation;
  const speaking = state.speaking !== null;
  // On a phone, the keyboard needs the room while they type.
  const whileEditing = editing ? 'hidden wide:block' : '';
  // The spoken line is large, and answers can't be picked until it's over.
  const whileBusy = editing || speaking ? 'hidden wide:block' : '';

  return (
    <main className="h-dvh overflow-y-auto bg-paper wide:grid wide:items-center">
      <div className="mx-auto flex h-full max-w-xl flex-col gap-4 p-4 wide:grid wide:max-h-170 wide:w-full wide:max-w-6xl wide:grid-cols-2 wide:grid-rows-[minmax(0,1fr)_auto] wide:gap-x-8 wide:p-8">
        <HeardCard state={state} listening={listening} />
        <div className="flex shrink-0 flex-col gap-4 wide:row-span-2 wide:overflow-y-auto wide:p-1">
          {state.problem && <Notice problem={state.problem} onRetry={conversation.retry} />}
          <div className={whileBusy}>
            <AnswerGrid state={state} onToggle={conversation.toggle} onMore={conversation.more} />
          </div>
          <SentenceCard
            state={state}
            joining={joining}
            editing={editing}
            onEditing={onEditing}
            onEdit={conversation.edit}
            onSpeak={conversation.speak}
            onStop={conversation.stopSpeaking}
          />
          <div className={whileEditing}>
            <PhraseRow disabled={speaking} onPick={conversation.speakPhrase} />
          </div>
        </div>
        <ListenBar
          listening={listening}
          speaking={speaking}
          onClick={conversation.toggleListening}
        />
      </div>
    </main>
  );
}

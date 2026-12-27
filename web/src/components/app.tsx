'use client';

import { useEffect, useState } from 'react';

import { Home } from '@/components/home/home';
import { Start } from '@/components/start/start';
import { TalkScreen } from '@/components/talk/talk-screen';
import { useConversation } from '@/hooks/use-conversation';
import { usePageSize } from '@/hooks/use-page-size';
import { saveProfile, useProfile } from '@/hooks/use-stored';

/** The questions the first time, then home, and the talk from there. */
export function App() {
  const profile = useProfile();
  const conversation = useConversation();
  const [changing, setChanging] = useState(false);
  usePageSize();

  const language = profile?.language;
  useEffect(() => {
    if (language) document.documentElement.lang = language;
  }, [language]);

  // The page has loaded, but not yet what this browser has stored.
  if (!profile) return <main className="h-(--app-height)" />;
  if (!profile.done || changing) {
    return (
      <Start
        profile={profile}
        onDone={() => {
          saveProfile({ done: true });
          setChanging(false);
        }}
      />
    );
  }
  if (conversation.state.open) return <TalkScreen conversation={conversation} />;
  return (
    <Home profile={profile} conversation={conversation} onChange={() => setChanging(true)} />
  );
}

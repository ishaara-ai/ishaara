import { LoudIcon, MicOffIcon, OfflineIcon } from '@/components/ui/icons';
import { Notice } from '@/components/ui/notice';
import type { Conversation } from '@/hooks/use-conversation';
import { useWords } from '@/hooks/use-stored';
import { hardToHear, needsAnswers } from '@/lib/talk/turn';

type TalkNoticeProps = { conversation: Conversation; online: boolean };

/** The one thing in the way of the talk now, most serious first. What was said stays on screen. */
export function TalkNotice({ conversation, online }: TalkNoticeProps) {
  const { state, mic, turnOnMic, dispatch } = conversation;
  const { problem } = state;
  const words = useWords();
  const icon = 'size-9';
  const retry = needsAnswers(state)
    ? { label: words.tryAgain, onClick: () => dispatch({ type: 'retry' }) }
    : undefined;

  const offline = (action?: typeof retry) => (
    <Notice
      icon={<OfflineIcon className={icon} />}
      title={words.offline}
      hint={words.offlineHint}
      action={action}
    />
  );

  if (!online) return offline();
  if (mic === 'off' || mic === 'blocked') {
    return (
      <Notice
        icon={<MicOffIcon className={icon} />}
        title={words.micOff}
        hint={mic === 'blocked' ? words.micBlocked : words.micOffHint}
        action={{ label: words.turnOn, onClick: turnOnMic }}
      />
    );
  }
  // The phone is online, and only the server was out of reach. This comes after the mic, since an
  // old failure must not hide the button that turns the mic back on.
  if (problem === 'offline') return offline(retry);
  if (problem === 'failed') return <Notice title={words.failed} action={retry} />;
  if (problem === 'nothingNew') return <Notice role="status" title={words.nothingNew} />;
  if (hardToHear(state)) {
    return (
      <Notice
        icon={<LoudIcon className={icon} />}
        title={words.hardToHear}
        hint={words.hardToHearHint}
      />
    );
  }
  if (problem === 'missed') return <Notice role="status" title={words.missed} />;
  return null;
}

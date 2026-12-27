import type { ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { VoiceIcon } from '@/components/ui/icons';

type SayButtonProps = Omit<ComponentProps<typeof Button>, 'kind' | 'children'> & { text: string };

/** A whole line that the phone says at one tap. */
export function SayButton({ text, className = '', ...props }: SayButtonProps) {
  return (
    <Button
      kind="field"
      aria-label={`Say now: ${text}`}
      className={`flex shrink-0 items-center gap-3.5 rounded-[18px] px-4 text-left text-[23px] ${className}`}
      {...props}>
      <VoiceIcon />
      {text}
    </Button>
  );
}

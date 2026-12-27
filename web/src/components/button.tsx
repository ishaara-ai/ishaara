import type { ComponentProps } from 'react';

const KINDS = {
  /** Orange is only for what makes the phone speak. */
  voice: 'border-voice bg-voice text-on-voice font-semibold',
  solid: 'border-reply-text bg-reply-text text-talk-latest font-semibold',
  line: 'border-reply-text bg-transparent text-reply-text font-medium',
  field: 'border-reply-text bg-reply-field text-reply-text font-medium',
  /** The next two are for the navy background. */
  light: 'border-talk-latest bg-talk-latest text-reply-text font-semibold',
  outline: 'border-talk-older-3 bg-transparent text-talk-older-1 font-medium',
};

type ButtonProps = ComponentProps<'button'> & { kind: keyof typeof KINDS };

export function Button({ kind, className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`min-h-13 touch-manipulation border-2 leading-tight not-disabled:cursor-pointer active:not-disabled:opacity-75 disabled:border-dashed disabled:border-reply-text-soft disabled:bg-transparent disabled:text-reply-text-soft ${KINDS[kind]} ${className}`}
      {...props}
    />
  );
}

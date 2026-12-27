import type { ComponentProps } from 'react';

const KINDS = {
  /** The one next step. */
  main: 'bg-text text-ink font-semibold',
  plain: 'bg-surface text-text font-medium',
  /** What the user picked. */
  picked: 'bg-picked text-ink font-semibold',
  /** Yellow is only for the user's voice. */
  voice: 'bg-voice text-ink font-semibold',
  bare: 'text-text font-medium',
};

const OFF = {
  main: 'disabled:bg-sheet disabled:text-text-2',
  plain: 'disabled:opacity-50',
  picked: '',
  voice: 'disabled:bg-sheet disabled:text-text-2 disabled:ring-2 disabled:ring-surface disabled:ring-inset',
  bare: 'disabled:text-text-3',
};

type ButtonProps = ComponentProps<'button'> & { kind: keyof typeof KINDS };

export function Button({ kind, className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`press touch-manipulation leading-tight ${KINDS[kind]} ${OFF[kind]} ${className}`}
      {...props}
    />
  );
}

/** For a button beside the text box. A press would otherwise close the keyboard and move it away. */
export const keepKeyboard: ComponentProps<'button'>['onMouseDown'] = (event) =>
  event.preventDefault();

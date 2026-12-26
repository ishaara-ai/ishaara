import type { ReactNode } from 'react';

const KINDS = {
  plain: 'border-line bg-white text-[17px]',
  picked: 'border-indigo bg-picked text-[17px]',
  quiet: 'border-line bg-transparent text-[17px]',
  main: 'border-indigo bg-indigo text-xl text-white hover:not-disabled:bg-indigo/90',
};

type TileProps = {
  children: ReactNode;
  onClick: () => void;
  kind?: keyof typeof KINDS;
  disabled?: boolean;
  /** Set for buttons that switch on and off. */
  pressed?: boolean;
  label?: string;
  className?: string;
};

export function Tile({
  children,
  onClick,
  kind = 'plain',
  disabled,
  pressed,
  label,
  className = '',
}: TileProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-14 touch-manipulation rounded-[14px] border-[1.5px] px-2 py-1.5 leading-tight font-medium transition-colors not-disabled:cursor-pointer hover:not-disabled:border-indigo active:not-disabled:opacity-75 disabled:opacity-40 ${KINDS[kind]} ${className}`}>
      {children}
    </button>
  );
}

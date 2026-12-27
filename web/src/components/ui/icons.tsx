import type { ReactNode } from 'react';

type IconProps = { className?: string };

function Icon({
  className = 'size-7',
  width = 2.2,
  children,
}: IconProps & { width?: number; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden>
      {children}
    </svg>
  );
}

/** A raised hand, for joining the talk. */
export function HandIcon({ className }: IconProps) {
  return (
    <Icon className={className} width={1.8}>
      <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11" />
      <path d="M11 11V4a1.5 1.5 0 0 1 3 0v7" />
      <path d="M14 11V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.2 7-5.7 7-2.6 0-4-1.2-5.2-3.4l-2.2-4a1.5 1.5 0 0 1 2.5-1.6L8 14" />
    </Icon>
  );
}

/** Orange sound waves. Marks what the phone says at one tap, and moves while it speaks. */
export function VoiceIcon({ className = 'size-8', moving }: IconProps & { moving?: boolean }) {
  return (
    <Icon className={`text-voice ${moving ? 'voice-moving' : ''} ${className}`} width={2.6}>
      <path d="M3 10.5v3" />
      <path d="M7.5 7.5v9" />
      <path d="M12 4v16" />
      <path d="M16.5 7.5v9" />
      <path d="M21 10.5v3" />
    </Icon>
  );
}

export function ChevronIcon({ up, className = 'size-8' }: IconProps & { up?: boolean }) {
  return (
    <Icon className={className} width={2.4}>
      <path d={up ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} />
    </Icon>
  );
}

export function KeyboardIcon({ className }: IconProps) {
  return (
    <Icon className={className} width={2}>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14.5h8" />
    </Icon>
  );
}

export function PlusIcon({ className }: IconProps) {
  return (
    <Icon className={className} width={2.4}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function MicIcon({ className }: IconProps) {
  return (
    <Icon className={className} width={2}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </Icon>
  );
}

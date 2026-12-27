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

/** Sound waves. In yellow they mark what the phone says at one tap, and move while it speaks. */
export function WaveIcon({ className = 'size-8', moving }: IconProps & { moving?: boolean }) {
  return (
    <Icon className={`${moving ? 'wave-moving' : ''} ${className}`} width={2.6}>
      <path d="M3 10.5v3" />
      <path d="M7.5 7.5v9" />
      <path d="M12 4v16" />
      <path d="M16.5 7.5v9" />
      <path d="M21 10.5v3" />
    </Icon>
  );
}

export function ChevronIcon({ up, className = 'size-7' }: IconProps & { up?: boolean }) {
  return (
    <Icon className={className} width={2.4}>
      <path d={up ? 'M6 14.5l6-6 6 6' : 'M6 9.5l6 6 6-6'} />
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

export function BackIcon({ className }: IconProps) {
  return (
    <Icon className={className} width={2.4}>
      <path d="M14.5 5l-7 7 7 7" />
    </Icon>
  );
}

export function ChatIcon({ className }: IconProps) {
  return (
    <Icon className={className} width={2}>
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" />
      <path d="M8.5 8.5h7M8.5 11.8h4" />
    </Icon>
  );
}

/** Three sliders, for changing the answers given at the start. */
export function SettingsIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 7h8M18 7h2M4 17h2M12 17h8" />
      <circle cx="15" cy="7" r="2.5" />
      <circle cx="9" cy="17" r="2.5" />
    </Icon>
  );
}

export function OfflineIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M2.5 9.5a14 14 0 0 1 19 0M6 13a9 9 0 0 1 12 0M9.5 16.5a4 4 0 0 1 5 0M12 20h.01M4 3l16 18" />
    </Icon>
  );
}

export function MicOffIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M9 6a3 3 0 0 1 6 0v5M9 9v3a3 3 0 0 0 4.5 2.6M6 11.5a6 6 0 0 0 9.5 4.9M18 11.5a6 6 0 0 1-.5 2.4M12 17.5V21M4 3l16 18" />
    </Icon>
  );
}

export function LoudIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18.5 6a9 9 0 0 1 0 12" />
    </Icon>
  );
}

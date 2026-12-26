import { useBars } from '@/lib/bars';

type MicButtonProps = { listening: boolean; disabled: boolean; onClick: () => void };

export function MicButton({ listening, disabled, onClick }: MicButtonProps) {
  return (
    <div className="relative grid size-31 shrink-0 place-items-center">
      <Halo listening={listening} />
      <button
        type="button"
        aria-label={listening ? 'Stop listening' : 'Listen'}
        disabled={disabled}
        onClick={onClick}
        className={`relative grid size-20 touch-manipulation place-items-center rounded-full text-white transition active:scale-95 not-disabled:cursor-pointer ${
          listening
            ? 'bg-recording shadow-[0_6px_16px_rgba(213,48,62,0.35)]'
            : 'bg-indigo shadow-[0_6px_16px_rgba(38,48,155,0.35)]'
        }`}>
        {listening ? (
          <svg viewBox="0 0 24 24" className="size-8" fill="currentColor" aria-hidden>
            <rect x="6" y="6" width="12" height="12" rx="1.5" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="size-9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
          </svg>
        )}
      </button>
    </div>
  );
}

/** Swells with the newest sound. */
function Halo({ listening }: { listening: boolean }) {
  const [newest] = useBars();
  return (
    <span
      className="absolute inset-0 rounded-full bg-white/45 shadow-[0_0_0_1px_rgba(255,255,255,0.6),0_8px_28px_rgba(38,48,155,0.14)] transition-transform duration-150 ease-linear"
      style={{ transform: `scale(${listening ? 1 + newest * 0.2 : 1})` }}
    />
  );
}

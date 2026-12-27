/** The line that makes the i, and the name. */
export function Logo() {
  return (
    <div className="flex h-13 shrink-0 items-center gap-3">
      <svg viewBox="-8 18 170 112" aria-hidden className="h-11 w-14" fill="none">
        <path
          d="M0 111C38 110 65 90 75 58C69 84 65 112 86 112C108 112 126 90 152 78"
          stroke="currentColor"
          strokeWidth="13"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="78" cy="32" r="12" className="fill-dot" />
      </svg>
      <span className="text-[26px] font-semibold tracking-tight">ishaara</span>
    </div>
  );
}

import type { ReactNode } from 'react';

type NoticeProps = {
  icon?: ReactNode;
  title: string;
  hint?: string;
  action?: { label: string; onClick: () => void };
  /** `status` waits for a screen reader to finish, and `alert` doesn't. */
  role?: 'alert' | 'status';
};

/** Says what went wrong, or what a tap just did, with a button when there's something to do. */
export function Notice({ icon, title, hint, action, role = 'alert' }: NoticeProps) {
  return (
    <div
      role={role}
      className="fade-in mx-3.5 mt-2.5 flex shrink-0 items-center gap-3.5 rounded-[28px] bg-text py-3 pr-3 pl-4.5 text-ink">
      {icon}
      <p className="min-w-0 flex-1 text-lg leading-[26px] font-medium">
        <b className="block text-[22px] leading-[30px] font-semibold">{title}</b>
        {hint}
      </p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="press min-h-14 max-w-[45%] shrink-0 touch-manipulation rounded-full bg-ink px-5 text-lg leading-6 font-semibold text-text">
          {action.label}
        </button>
      )}
    </div>
  );
}

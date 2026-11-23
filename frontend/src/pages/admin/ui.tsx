import { useEffect, useRef, useState, type ReactNode } from 'react';

export const btn =
  'inline-flex items-center justify-center gap-2 rounded-[10px] border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50';
export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-[10px] bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
export const btnDanger =
  'inline-flex items-center justify-center gap-2 rounded-[10px] border border-red-300 bg-white px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50';
export const input =
  'w-full rounded-[10px] border border-slate-300 bg-white px-3 py-2.5 aria-[invalid=true]:border-brand-600 aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-brand-100';
export const label = 'block text-sm font-semibold text-slate-900';

export const ist = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export function Avatar({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-slate-100 font-semibold text-slate-700 ${size === 'lg' ? 'size-14 text-lg' : 'size-9 text-[13px]'}`}
    >
      {initials(name)}
    </span>
  );
}

export function Page({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] font-bold tracking-tight">{title}</h1>
          {description && <p className="max-w-3xl text-slate-600">{description}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function Card({
  title,
  aside,
  className = '',
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`rounded-[14px] border border-slate-200 bg-white p-5 ${className}`}>
      {title && (
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-base font-bold">{title}</h2>
          {aside && <span className="text-xs text-slate-500">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[14px] border border-slate-200 bg-white">
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export const th =
  'px-4 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-slate-600 uppercase';
export const td = 'px-4 py-3.5 border-t border-slate-100 align-middle';

export function Err({ error }: { error: Error | null }) {
  return error ? (
    <p role="alert" className="text-sm text-red-700">
      {error.message}
    </p>
  ) : null;
}

/**
 * Modal confirm in place of window.prompt/confirm. `expect` makes the user type that exact text first;
 * `askReason` adds an optional free-text field whose value is passed to onConfirm.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  expect,
  askReason,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  expect?: string;
  askReason?: string;
  onConfirm: (text: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setText('');
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open]);
  const ok = !expect || text.trim() === expect;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="confirm-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/45"
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          if (!ok) return e.preventDefault();
          onConfirm(text.trim());
        }}
      >
        <div className="flex gap-3.5 px-6 pt-6">
          {danger && (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
              <Icon name="alert" />
            </span>
          )}
          <div className="space-y-1.5">
            <h2 id="confirm-title" className="text-lg font-bold">
              {title}
            </h2>
            <div className="text-sm leading-relaxed text-slate-600">{body}</div>
          </div>
        </div>
        {(expect || askReason) && (
          <div className="space-y-1.5 px-6 pt-4">
            <label htmlFor="confirm-text" className={label}>
              {expect ? (
                <>
                  Type{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[13px] break-all">
                    {expect}
                  </code>{' '}
                  to confirm
                </>
              ) : (
                askReason
              )}
            </label>
            <input
              id="confirm-text"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className={`${input} ${expect ? 'font-mono text-sm' : ''}`}
            />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
          <button type="button" className={btn} onClick={() => ref.current?.close()}>
            Go back
          </button>
          <button
            type="submit"
            disabled={!ok}
            className={
              danger
                ? 'inline-flex items-center rounded-[10px] bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50'
                : btnPrimary
            }
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}

const ICONS = {
  agreements: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6 6 0 0 1 3.5 5.5" />
    </>
  ),
  templates: (
    <>
      <path d="M12 3 3 8l9 5 9-5z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  log: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  retention: (
    <>
      <rect x="3" y="4" width="18" height="5" rx="1" />
      <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  logout: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />,
  back: <path d="m15 6-6 6 6 6" />,
  check: <path d="m5 12 5 5 9-10" />,
  shield: (
    <>
      <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  send: <path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />,
  copy: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  alert: (
    <>
      <path d="M12 9v4M12 17h.01" />
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </>
  ),
  play: <path d="M8 5v14l11-7z" fill="currentColor" />,
} as const;

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {ICONS[name]}
    </svg>
  );
}

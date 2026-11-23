import type { AgreementStatus } from '../shared/index';

const STYLES: Record<AgreementStatus, [label: string, pill: string, dot: string]> = {
  DRAFT: ['Draft', 'bg-slate-100 text-slate-700', 'bg-slate-400'],
  SENT: ['Sent', 'bg-sky-100 text-sky-800', 'bg-sky-600'],
  OPENED: ['Opened', 'bg-indigo-100 text-indigo-800', 'bg-indigo-600'],
  VERIFIED: ['Verified', 'bg-amber-100 text-amber-900', 'bg-amber-600'],
  SIGNED: ['Signed', 'bg-green-100 text-green-800', 'bg-green-600'],
  EXPIRED: ['Expired', 'bg-orange-100 text-orange-900', 'bg-orange-600'],
  CANCELLED: ['Cancelled', 'bg-red-100 text-red-800', 'bg-red-600'],
};

export function StatusBadge({ status }: { status: AgreementStatus }) {
  const [label, pill, dot] = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap ${pill}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

/** How far the customer got: sent → opened → OTP verified → signed. Closed agreements show grey. */
const STEP: Partial<Record<AgreementStatus, number>> = {
  SENT: 1,
  OPENED: 2,
  VERIFIED: 3,
  SIGNED: 4,
};

export function SigningProgress({ status }: { status: AgreementStatus }) {
  const n = STEP[status] ?? 0;
  const on = status === 'SIGNED' ? 'bg-green-600' : 'bg-brand-600';
  return (
    <span
      role="img"
      aria-label={`${n} of 4 signing steps done`}
      className="grid w-32 grid-cols-4 gap-[3px]"
    >
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`h-[5px] rounded-full ${i <= n ? on : 'bg-slate-200'}`} />
      ))}
    </span>
  );
}

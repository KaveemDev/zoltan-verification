import {
  AgreementStatus,
  DocumentType,
  formatPackageLabel,
  PackageType,
  type ListAgreementsQuery,
} from '../shared/index';
import { Link, useSearchParams } from 'react-router';
import { SigningProgress, StatusBadge } from '../components/StatusBadge';
import { useAgreements } from '../lib/agreements';
import { Avatar, btn, btnPrimary, Icon, Page, th, td } from './admin/ui';

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' });

const DOC_TYPE_LABEL: Record<DocumentType, string> = {
  AGREEMENT: 'Agreement',
  SATISFACTION_LETTER: 'Satisfaction letter',
};
const PACKAGE_LABEL: Record<PackageType, string> = {
  VISA: 'Visa',
  TRAVEL: 'Travel',
  BOTH: 'Visa + Travel',
  OTHER: 'Other',
};
const STEP_LABEL: Record<AgreementStatus, string> = {
  DRAFT: 'Not sent',
  SENT: 'Link sent',
  OPENED: 'Opened link',
  VERIFIED: 'OTP verified · signing',
  SIGNED: 'Complete',
  EXPIRED: 'Link expired',
  CANCELLED: 'Cancelled',
};
const TABS: [AgreementStatus | '', string][] = [
  ['', 'All'],
  ['SENT', 'Sent'],
  ['OPENED', 'Opened'],
  ['VERIFIED', 'Verified'],
  ['SIGNED', 'Signed'],
  ['EXPIRED', 'Expired'],
  ['CANCELLED', 'Cancelled'],
];
const field =
  'flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-600';

export function AgreementsPage() {
  const [params, setParams] = useSearchParams();
  const query: ListAgreementsQuery = {
    q: params.get('q') ?? undefined,
    status: (params.get('status') as AgreementStatus | null) ?? undefined,
    documentType: (params.get('documentType') as DocumentType | null) ?? undefined,
    packageType: (params.get('packageType') as PackageType | null) ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    page: Number(params.get('page') ?? 1),
  };
  const { data, isLoading, isError, isFetching } = useAgreements(query);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtered = !!(query.q || query.documentType || query.packageType || query.from || query.to);

  const update = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p);
  };

  return (
    <Page
      title="Agreements"
      description="Every agreement your team has sent, and where each customer is in signing."
      actions={
        <Link to="/agreements/new" className={`${btnPrimary} h-[42px]`}>
          <Icon name="plus" />
          New agreement
        </Link>
      }
    >
      <section
        aria-label="Agreement list"
        className="overflow-hidden rounded-[14px] border border-slate-200 bg-white"
      >
        <nav
          aria-label="Filter by status"
          className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3 pt-2"
        >
          {TABS.map(([s, label]) => {
            const on = (query.status ?? '') === s;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => update({ status: s, page: undefined })}
                className={`border-b-2 px-3 py-2.5 text-sm whitespace-nowrap ${
                  on
                    ? 'border-brand-600 font-semibold text-slate-900'
                    : 'border-transparent font-medium text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
                {on && data && (
                  <span className="ml-1.5 font-medium text-slate-500">{data.total}</span>
                )}
              </button>
            );
          })}
        </nav>

        <form
          className="flex flex-wrap gap-2.5 border-b border-slate-200 bg-slate-50/60 px-4 py-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            const q = new FormData(e.currentTarget).get('q') as string;
            update({ q: q.trim() || undefined, page: undefined });
          }}
        >
          <label className={`${field} min-w-56 flex-1 text-slate-500`}>
            <Icon name="search" size={16} />
            <span className="sr-only">Search</span>
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={query.q}
              placeholder="Name, phone or agreement ID"
              className="min-w-0 grow bg-transparent text-slate-900 outline-none"
            />
          </label>
          <label className={field}>
            Type
            <select
              value={query.documentType ?? ''}
              onChange={(e) => update({ documentType: e.target.value, page: undefined })}
              className="bg-transparent font-semibold text-slate-900"
            >
              <option value="">All types</option>
              {DocumentType.options.map((d) => (
                <option key={d} value={d}>
                  {DOC_TYPE_LABEL[d]}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            Package
            <select
              value={query.packageType ?? ''}
              onChange={(e) => update({ packageType: e.target.value, page: undefined })}
              className="bg-transparent font-semibold text-slate-900"
            >
              <option value="">All</option>
              {PackageType.options.map((p) => (
                <option key={p} value={p}>
                  {PACKAGE_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            From
            <input
              type="date"
              value={query.from ?? ''}
              onChange={(e) => update({ from: e.target.value, page: undefined })}
              className="bg-transparent font-semibold text-slate-900"
            />
          </label>
          <label className={field}>
            To
            <input
              type="date"
              value={query.to ?? ''}
              onChange={(e) => update({ to: e.target.value, page: undefined })}
              className="bg-transparent font-semibold text-slate-900"
            />
          </label>
          {filtered && (
            <button
              type="button"
              onClick={() =>
                update({
                  q: undefined,
                  documentType: undefined,
                  packageType: undefined,
                  from: undefined,
                  to: undefined,
                  page: undefined,
                })
              }
              className="h-10 px-2 text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              Clear filters
            </button>
          )}
        </form>

        {isLoading ? (
          <p className="px-4 py-10 text-center text-slate-600">Loading…</p>
        ) : isError ? (
          <p role="alert" className="px-4 py-10 text-center text-red-700">
            Could not load agreements.
          </p>
        ) : data!.items.length === 0 ? (
          <div className="space-y-3 px-4 py-14 text-center">
            <p className="font-semibold">No agreements found</p>
            <p className="text-sm text-slate-600">
              {filtered || query.status
                ? 'Try clearing the filters.'
                : 'Create the first one to get started.'}
            </p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${isFetching ? 'opacity-70' : ''}`}>
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    Customer
                  </th>
                  <th scope="col" className={th}>
                    Package
                  </th>
                  <th scope="col" className={th}>
                    Progress
                  </th>
                  <th scope="col" className={th}>
                    Status
                  </th>
                  <th scope="col" className={th}>
                    Created
                  </th>
                </tr>
              </thead>
              <tbody>
                {data!.items.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className={td}>
                      <Link
                        to={`/agreements/${a.id}`}
                        className="flex items-center gap-3 text-slate-900 no-underline"
                      >
                        <Avatar name={a.customerName} />
                        <span className="flex min-w-0 flex-col">
                          <span className="flex flex-wrap items-center gap-1.5 font-semibold hover:text-brand-700">
                            {a.customerName}
                            {a.documentType === 'SATISFACTION_LETTER' && (
                              <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                                Satisfaction letter
                              </span>
                            )}
                          </span>
                          <span className="text-xs text-slate-500">{a.customerPhone}</span>
                        </span>
                      </Link>
                    </td>
                    <td className={td}>
                      <span className="flex flex-col">
                        <span className="font-medium">
                          {formatPackageLabel(a.packageType, a.customService)}
                        </span>
                        <span className="text-xs text-slate-500">{a.destination}</span>
                      </span>
                    </td>
                    <td className={td}>
                      <span className="flex flex-col gap-1.5">
                        <SigningProgress status={a.status} />
                        <span className="text-xs text-slate-600">{STEP_LABEL[a.status]}</span>
                        {a.status === 'SIGNED' && a.signedCopyOpenedAt && (
                          <span className="text-xs font-medium text-green-700">
                            Signed email opened
                          </span>
                        )}
                        {a.status === 'SIGNED' && !a.signedCopyOpenedAt && a.signedCopySentAt && (
                          <span className="text-xs text-amber-700">
                            Signed email sent · not opened
                          </span>
                        )}
                        {a.documentType === 'AGREEMENT' && a.latestSatisfactionLetter && (
                          <span
                            className={`text-xs font-medium ${
                              a.latestSatisfactionLetter.status === 'SIGNED'
                                ? 'text-purple-700'
                                : 'text-slate-600'
                            }`}
                          >
                            Satisfaction letter:{' '}
                            {a.latestSatisfactionLetter.status === 'SIGNED'
                              ? 'Signed'
                              : a.latestSatisfactionLetter.status.toLowerCase()}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className={td}>
                      <StatusBadge status={a.status} />
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{fmt(a.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > 0 && (
          <nav
            aria-label="Pagination"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[13px] text-slate-600"
          >
            <span>
              Showing {(data.page - 1) * data.pageSize + 1}–
              {Math.min(data.page * data.pageSize, data.total)} of {data.total}
            </span>
            {data.total > data.pageSize && (
              <span className="flex items-center gap-2">
                <button
                  disabled={data.page <= 1}
                  onClick={() => update({ page: String(data.page - 1) })}
                  className={btn}
                >
                  Previous
                </button>
                <span>
                  Page {data.page} of {pages}
                </span>
                <button
                  disabled={data.page >= pages}
                  onClick={() => update({ page: String(data.page + 1) })}
                  className={btn}
                >
                  Next
                </button>
              </span>
            )}
          </nav>
        )}
      </section>
    </Page>
  );
}

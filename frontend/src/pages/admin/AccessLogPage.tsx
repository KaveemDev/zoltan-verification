import { useState } from 'react';
import { Link } from 'react-router';
import { useAccessLog } from '../../lib/admin';
import { btn, Err, ist, Page, Panel, td, th } from './ui';

const ACTION: Record<string, [label: string, style: string]> = {
  VIDEO_VIEWED: ['Viewed video', 'bg-indigo-100 text-indigo-800'],
  PDF_VIEWED: ['Viewed PDF', 'bg-sky-100 text-sky-800'],
  PDF_DOWNLOADED: ['Downloaded PDF', 'bg-sky-100 text-sky-800'],
  BUNDLE_DOWNLOADED: ['Downloaded evidence bundle', 'bg-amber-100 text-amber-900'],
  INTEGRITY_CHECKED: ['Ran integrity check', 'bg-green-100 text-green-800'],
  PURGED: ['Purged agreement', 'bg-red-100 text-red-800'],
};

export function AccessLogPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useAccessLog(page);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Page
      title="Access log"
      description="Every time someone opens customer evidence, it is written here. Entries cannot be edited or removed."
    >
      <Panel>
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr>
              <th className={th}>When (IST)</th>
              <th className={th}>Who</th>
              <th className={th}>What</th>
              <th className={th}>Agreement</th>
              <th className={th}>IP address</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td className={td} colSpan={5}>
                  Loading…
                </td>
              </tr>
            )}
            {data?.items.length === 0 && (
              <tr>
                <td className={`${td} py-10 text-center text-slate-600`} colSpan={5}>
                  Nothing yet.
                </td>
              </tr>
            )}
            {data?.items.map((r) => {
              const [label, style] = ACTION[r.action] ?? [r.action, 'bg-slate-100 text-slate-700'];
              return (
                <tr key={r.id}>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{ist(r.createdAt)}</td>
                  <td className={`${td} font-medium`}>{r.user.name}</td>
                  <td className={td}>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${style}`}
                    >
                      {label}
                    </span>
                  </td>
                  <td className={`${td} font-mono text-xs`}>
                    {r.agreementId ? (
                      <Link to={`/agreements/${r.agreementId}`}>{r.agreementId}</Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={`${td} font-mono text-[13px] text-slate-700`}>{r.ip ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data && data.total > data.pageSize && (
          <nav
            aria-label="Pagination"
            className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[13px] text-slate-600"
          >
            <span>
              Page {page} of {pages}
            </span>
            <span className="flex gap-2">
              <button className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button className={btn} disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </span>
          </nav>
        )}
      </Panel>
      <Err error={error} />
    </Page>
  );
}

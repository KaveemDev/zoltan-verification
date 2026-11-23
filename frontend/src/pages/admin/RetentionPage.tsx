import { useState } from 'react';
import { Link } from 'react-router';
import type { RetentionItem } from '../../shared/index';
import { usePurge, useRetention } from '../../lib/admin';
import { StatusBadge } from '../../components/StatusBadge';
import { btnDanger, ConfirmDialog, Err, Icon, ist, Page, Panel, td, th } from './ui';

export function RetentionPage() {
  const { data, isLoading, error } = useRetention();
  const purge = usePurge();
  const [target, setTarget] = useState<RetentionItem | null>(null);

  return (
    <Page
      title="Retention"
      description="Closed agreements past the retention period. Purging deletes personal data but keeps a record that the agreement existed."
    >
      <div className="flex gap-3.5 rounded-[14px] border border-slate-200 bg-white p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-orange-100 text-orange-800">
          <Icon name="clock" size={20} />
        </span>
        <div className="space-y-0.5 text-sm">
          <p className="font-semibold">
            {data
              ? `${data.length} agreement${data.length === 1 ? ' is' : 's are'} due for purging`
              : 'Due for purging'}
          </p>
          <p className="text-slate-600">
            A daily job lists agreements past RETENTION_YEARS (default 3 years after signing).
            Nothing is deleted automatically. Purging is also how you act on a customer's deletion
            request: cancel the agreement first if it is still open.
          </p>
        </div>
      </div>
      <Panel>
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr>
              <th className={th}>Customer</th>
              <th className={th}>Status</th>
              <th className={th}>Signed</th>
              <th className={th}>Due since</th>
              <th className={th}>
                <span className="sr-only">Actions</span>
              </th>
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
            {data?.length === 0 && (
              <tr>
                <td className={`${td} py-10 text-center text-slate-600`} colSpan={5}>
                  Nothing is due for deletion.
                </td>
              </tr>
            )}
            {data?.map((a) => (
              <tr key={a.id}>
                <td className={td}>
                  <Link to={`/agreements/${a.id}`} className="font-semibold no-underline">
                    {a.customerName}
                  </Link>
                  <div className="font-mono text-xs text-slate-500">{a.id}</div>
                </td>
                <td className={td}>
                  <StatusBadge status={a.status} />
                </td>
                <td className={`${td} text-slate-600`}>{a.signedAt ? ist(a.signedAt) : '—'}</td>
                <td className={`${td} font-medium text-orange-800`}>{ist(a.retentionDueAt)}</td>
                <td className={`${td} text-right`}>
                  <button
                    className={btnDanger}
                    disabled={purge.isPending}
                    onClick={() => setTarget(a)}
                  >
                    Purge…
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Err error={error ?? purge.error} />
      <ConfirmDialog
        open={!!target}
        danger
        title={`Purge ${target?.customerName}'s data?`}
        body="Permanently deletes the PDFs, video, audit trail and personal details. A record that the purge happened is kept in the access log."
        expect={target?.id}
        confirmLabel="Purge permanently"
        onConfirm={(typed) => target && purge.mutate({ id: target.id, confirmId: typed })}
        onClose={() => setTarget(null)}
      />
    </Page>
  );
}

import {
  formatPackageLabel,
  type AgreementDetail,
  type AuditEventType,
  type AuditEventView,
} from '../shared/index';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMe } from '../auth/useAuth';
import { usePurge } from '../lib/admin';
import { EVENT_LABEL } from '../components/eventLabels';
import { StatusBadge } from '../components/StatusBadge';
import {
  evidenceBundleHref,
  getPdfUrl,
  getVideoUrl,
  useAgreement,
  useAgreementActions,
  useCreateSatisfactionLetter,
  useTemplates,
  useUploadMissingPdf,
} from '../lib/agreements';
import { Avatar, btn, btnDanger, btnPrimary, Card, ConfirmDialog, Icon, input, label } from './admin/ui';

const ist = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }) + ' IST';
const istShort = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

const STEPS: [AuditEventType, string][] = [
  ['CREATED', 'Created'],
  ['MESSAGE_SENT', 'Link sent'],
  ['OPENED', 'Opened'],
  ['OTP_VERIFIED', 'OTP verified'],
  ['SIGNED', 'Signed'],
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  );
}

export function AgreementDetailPage() {
  const id = useParams().id!;
  const { data: a, isLoading, isError, error } = useAgreement(id);
  if (isLoading) return <p className="text-slate-600">Loading…</p>;
  if (isError || !a)
    return (
      <p role="alert" className="text-red-700">
        {error?.message ?? 'Not found'}
      </p>
    );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-600 no-underline hover:text-slate-900"
      >
        <Icon name="back" size={16} />
        Agreements
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={a.customerName} size="lg" />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[26px] font-bold">{a.customerName}</h1>
              {a.documentType === 'SATISFACTION_LETTER' && (
                <span className="inline-flex items-center rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
                  Satisfaction letter
                </span>
              )}
              <StatusBadge status={a.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
              <span>
                {formatPackageLabel(a.packageType, a.customService)} · {a.destination}
              </span>
              <span aria-hidden="true">·</span>
              <CopyId id={a.id} />
            </div>
          </div>
        </div>
        {!a.purgedAt && (
          <a href={evidenceBundleHref(a.id)} download className={`${btnPrimary} h-10`}>
            <Icon name="download" size={17} />
            Evidence bundle (ZIP)
          </a>
        )}
      </header>

      {a.purgedAt && (
        <p role="status" className="rounded-xl bg-slate-200 p-4 text-sm">
          Personal data, files and the audit trail were purged on {ist(a.purgedAt)}. This record is
          kept only to show the agreement existed.
        </p>
      )}
      {a.retentionDueAt && !a.purgedAt && (
        <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          Past its retention period since {ist(a.retentionDueAt)}. An admin can purge it.
        </p>
      )}

      {!a.purgedAt && <Progress a={a} />}

      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Details a={a} />
          <Documents a={a} />
          <Video a={a} />
          <Timeline events={a.events} />
        </div>
        <div className="space-y-5">
          <Actions a={a} />
          <SatisfactionLetters a={a} />
          {!a.purgedAt && <Evidence a={a} />}
          {a.notes && (
            <Card title="Notes">
              <p className="leading-relaxed text-slate-600">{a.notes}</p>
            </Card>
          )}
          <Purge a={a} />
        </div>
      </div>
    </div>
  );
}

function CopyId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1">
      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{id}</code>
      <button
        type="button"
        aria-label={copied ? 'Copied' : 'Copy agreement ID'}
        title={copied ? 'Copied' : 'Copy agreement ID'}
        onClick={() => navigator.clipboard?.writeText(id).then(() => setCopied(true))}
        className="flex size-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100"
      >
        <Icon name={copied ? 'check' : 'copy'} size={15} />
      </button>
    </span>
  );
}

const RANK: Partial<Record<AgreementDetail['status'], number>> = {
  SENT: 1,
  OPENED: 2,
  VERIFIED: 3,
  SIGNED: 4,
};

function Progress({ a }: { a: AgreementDetail }) {
  return (
    <section
      aria-label="Signing progress"
      className="rounded-[14px] border border-slate-200 bg-white px-6 py-5"
    >
      <ol className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {STEPS.map(([type, label], i) => {
          // The status covers steps whose event is missing (demo data, or an expired/failed send).
          const event = a.events.find((x) => x.type === type);
          const done = !!event || i === 0 || (RANK[a.status] ?? 0) >= i;
          const at = event?.createdAt ?? (i === 0 ? a.createdAt : i === 4 ? a.signedAt : null);
          const e = done ? { createdAt: at } : null;
          return (
            <li key={type} className="space-y-2">
              <span className="flex items-center gap-2">
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
                    e ? 'bg-green-600 text-white' : 'border-2 border-slate-300 bg-white'
                  }`}
                >
                  {e && <Icon name="check" size={14} />}
                </span>
                <span className={`h-0.5 grow rounded ${e ? 'bg-green-200' : 'bg-slate-200'}`} />
              </span>
              <span className={`block font-semibold ${e ? '' : 'text-slate-500'}`}>{label}</span>
              <span className="block text-xs text-slate-500">
                {e ? (e.createdAt ? istShort(e.createdAt) : 'Done') : 'Not yet'}
                {e && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Details({ a }: { a: AgreementDetail }) {
  const isSatisfaction = a.documentType === 'SATISFACTION_LETTER';
  return (
    <Card title={isSatisfaction ? 'Customer and letter details' : 'Customer and package'}>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
        <Field label="Mobile">{a.customerPhone}</Field>
        <Field label="Email">{a.customerEmail ?? '—'}</Field>
        <Field label="Package">
          {formatPackageLabel(a.packageType, a.customService)} · {a.destination}
        </Field>
        {isSatisfaction && (
          <>
            <Field label="Passport / ID Number">{a.passportNumber ?? '—'}</Field>
            <Field label="Place">{a.place ?? '—'}</Field>
            {a.parentAgreementId && (
              <Field label="Original agreement">
                <Link
                  to={`/agreements/${a.parentAgreementId}`}
                  className="font-mono text-xs text-brand-700 underline"
                >
                  {a.parentAgreementId}
                </Link>
              </Field>
            )}
          </>
        )}
        <Field label="Price">
          {a.currency} {Number(a.price).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </Field>
        <Field label="Template">v{a.templateVersion}</Field>
        <Field label="Consent wording">{a.consentTextVersion ?? '—'}</Field>
        <Field label="Created">
          {ist(a.createdAt)} by {a.createdBy.name}
        </Field>
        {a.status !== 'SIGNED' && a.status !== 'CANCELLED' && (
          <Field label="Link expires">{a.tokenExpiresAt ? ist(a.tokenExpiresAt) : '—'}</Field>
        )}
        <Field label="Signed">{a.signedAt ? ist(a.signedAt) : '—'}</Field>
        {a.status === 'SIGNED' && (
          <Field label="Signed copy email">
            {a.signedCopyOpenedAt ? (
              <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">
                Opened · {ist(a.signedCopyOpenedAt)}
              </span>
            ) : a.signedCopySentAt ? (
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Sent · {ist(a.signedCopySentAt)} (not opened yet)
              </span>
            ) : (
              'Not sent'
            )}
          </Field>
        )}
      </dl>
    </Card>
  );
}

function Documents({ a }: { a: AgreementDetail }) {
  const [viewing, setViewing] = useState<{ which: string; url: string } | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [error, setError] = useState('');
  const { resendSignedCopy } = useAgreementActions(a.id);
  const run = (fn: () => Promise<void>) => () => fn().catch((e: Error) => setError(e.message));
  const view = (which: 'original' | 'signed') =>
    run(async () => setViewing({ which, url: (await getPdfUrl(a.id, which)).url }));
  const download = (which: 'original' | 'signed') =>
    run(async () => void (window.location.href = (await getPdfUrl(a.id, which, true)).url));

  const doc = (which: 'original' | 'signed', title: string, meta: string) => (
    <div className="flex items-center gap-3.5 rounded-[10px] border border-slate-200 p-3.5">
      <span
        aria-hidden="true"
        className={`flex h-12 w-10 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${
          which === 'signed' ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'
        }`}
      >
        PDF
      </span>
      <div className="min-w-0 grow">
        <p className="font-semibold">{title}</p>
        <p className="truncate text-xs text-slate-500">{meta}</p>
      </div>
      {which === 'original' && !a.originalPdfSha256 ? (
        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          Not uploaded
        </span>
      ) : (
        <>
          <button className={btn} onClick={view(which)}>
            View
          </button>
          <button
            className={`${btn} px-2.5`}
            onClick={download(which)}
            aria-label={`Download ${title.toLowerCase()}`}
          >
            <Icon name="download" size={16} />
          </button>
        </>
      )}
    </div>
  );

  return (
    <Card title="Documents">
      <div className="space-y-2.5">
        {a.signedPdfSha256 &&
          doc(
            'signed',
            a.documentType === 'SATISFACTION_LETTER'
              ? 'Signed satisfaction letter'
              : 'Signed agreement',
            `${a.signedAt ? `Signed ${ist(a.signedAt)} · ` : ''}SHA-256 ${a.signedPdfSha256.slice(0, 6)}…${a.signedPdfSha256.slice(-6)}`,
          )}
        {doc(
          'original',
          a.documentType === 'SATISFACTION_LETTER'
            ? 'Original satisfaction letter'
            : 'Original agreement',
          `Template v${a.templateVersion}`,
        )}
      </div>
      {a.status === 'SIGNED' && a.customerEmail && !a.purgedAt && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btn}
            disabled={resendSignedCopy.isPending}
            onClick={() => resendSignedCopy.mutate()}
          >
            <Icon name="send" size={16} />
            {resendSignedCopy.isPending ? 'Sending…' : 'Resend signed copy email'}
          </button>
          {resendSignedCopy.data && (
            <span className="text-xs text-slate-600">
              {resendSignedCopy.data.sent ? 'Signed copy email sent.' : 'Could not send email.'}
            </span>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {viewing && (
        <div
          className={
            fullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-slate-900/90 p-3'
              : 'mt-3 space-y-2'
          }
        >
          <div className="flex items-center justify-between gap-2 rounded-t-[10px] bg-white px-3 py-2">
            <span className="text-sm font-semibold text-slate-800 capitalize">
              {viewing.which} agreement
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={btn}
                onClick={() => setFullScreen((f) => !f)}
              >
                {fullScreen ? 'Exit full screen' : 'Full screen'}
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => {
                  setFullScreen(false);
                  setViewing(null);
                }}
              >
                Close
              </button>
            </div>
          </div>
          <iframe
            key={viewing.url}
            src={viewing.url}
            title={`${viewing.which} PDF`}
            className={
              fullScreen
                ? 'w-full flex-1 rounded-b-[10px] border border-slate-200 bg-white'
                : 'h-[75vh] w-full rounded-[10px] border border-slate-200'
            }
          />
        </div>
      )}
    </Card>
  );
}

function Video({ a }: { a: AgreementDetail }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (!a.hasVideo) {
    return (
      <Card title="Confirmation video">
        <p className="text-slate-600">No video recorded yet.</p>
      </Card>
    );
  }
  return (
    <Card
      title="Confirmation video"
      aside={`${a.videoDurationSec?.toFixed(1)} s · ${a.videoMimeType?.split(';')[0]}`}
    >
      {url ? (
        <video src={url} controls playsInline className="max-h-[60vh] w-full rounded-xl bg-black" />
      ) : (
        <div className="flex aspect-video items-center justify-center rounded-xl bg-slate-900">
          <button
            type="button"
            aria-label="Play confirmation video"
            className="flex size-16 items-center justify-center rounded-full bg-white text-slate-900 hover:scale-105"
            onClick={() =>
              getVideoUrl(a.id).then(
                (r) => setUrl(r.url),
                (e: Error) => setError(e.message),
              )
            }
          >
            <Icon name="play" size={24} />
          </button>
        </div>
      )}
      <p className="mt-3 flex items-center gap-2 text-[13px] text-slate-600">
        <Icon name="eye" size={16} />
        Playing the video is recorded in the access log under your name.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </Card>
  );
}

const dotFor = (t: string) =>
  t === 'SIGNED'
    ? 'bg-green-600 ring-green-100'
    : t.endsWith('_FAILED')
      ? 'bg-red-600 ring-red-100'
      : t === 'CANCELLED' || t === 'EXPIRED'
        ? 'bg-orange-600 ring-orange-100'
        : 'bg-slate-400 ring-slate-100';

function Timeline({ events }: { events: AuditEventView[] }) {
  return (
    <Card title="Audit timeline" aside="All times IST · hash-chained">
      <ol>
        {events.map((e) => (
          <li key={e.id} className="flex gap-3.5">
            <span className="flex flex-col items-center">
              <span className={`mt-1.5 size-2.5 rounded-full ring-4 ${dotFor(e.type)}`} />
              <span className="my-1.5 w-0.5 grow bg-slate-100" />
            </span>
            <div className="min-w-0 grow pb-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{EVENT_LABEL[e.type] ?? e.type}</span>
                <time className="text-xs text-slate-500 tabular-nums" dateTime={e.createdAt}>
                  {ist(e.createdAt)}
                </time>
              </div>
              {(e.ip || e.userAgent) && (
                <p
                  className="truncate font-mono text-xs text-slate-500"
                  title={e.userAgent ?? undefined}
                >
                  {[e.ip, e.userAgent].filter(Boolean).join(' · ')}
                </p>
              )}
              <details className="text-xs">
                <summary className="cursor-pointer text-slate-500">Details</summary>
                <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2">
                  {JSON.stringify(
                    { seq: e.seq, metadata: e.metadata, device: e.deviceInfo, hash: e.hash },
                    null,
                    2,
                  )}
                </pre>
              </details>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Actions({ a }: { a: AgreementDetail }) {
  const { cancel, extend, resend } = useAgreementActions(a.id);
  const uploadPdf = useUploadMissingPdf(a.id);
  const { data: me } = useMe();
  const [hours, setHours] = useState(72);
  const [asking, setAsking] = useState<'resend' | 'cancel' | null>(null);
  const open = a.status !== 'SIGNED' && a.status !== 'CANCELLED';
  const missingPdf = !a.originalPdfSha256;
  const busy = cancel.isPending || extend.isPending || resend.isPending || uploadPdf.isPending;
  const err = cancel.error ?? extend.error ?? resend.error ?? uploadPdf.error;

  if (!open || a.purgedAt) return null;
  return (
    <Card title="Signing link">
      <div className="space-y-3">
        {missingPdf ? (
          <>
            <p className="rounded-[10px] bg-amber-50 p-3 text-sm text-amber-900">
              The PDF for this draft was never uploaded, so the signing link hasn&apos;t been sent
              yet.
            </p>
            <button
              className={`${btnPrimary} h-10 w-full`}
              disabled={busy}
              onClick={() => uploadPdf.mutate()}
            >
              <Icon name="send" size={17} />
              {uploadPdf.isPending ? 'Generating PDF & sending…' : 'Generate PDF & send link'}
            </button>
          </>
        ) : (
          <>
            {a.tokenExpiresAt && (
              <p className="flex items-center gap-2 rounded-[10px] bg-orange-50 p-3 text-sm text-orange-900">
                <Icon name="clock" />
                Expires {ist(a.tokenExpiresAt)}
              </p>
            )}
            <button
              className={`${btnPrimary} h-10 w-full`}
              disabled={busy}
              onClick={() => setAsking('resend')}
            >
              <Icon name="send" size={17} />
              Resend link by email
            </button>
            {resend.data && !resend.data.sent && (
              <p role="alert" className="text-sm text-red-700">
                The new link was created but sending failed. See the timeline.
              </p>
            )}
            <div className="flex gap-2">
              <label htmlFor="extend-hours" className="sr-only">
                Extend by
              </label>
              <select
                id="extend-hours"
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="min-w-0 flex-1 rounded-[10px] border border-slate-300 bg-white px-2 py-2 text-sm"
              >
                {[24, 48, 72, 168].map((h) => (
                  <option key={h} value={h}>
                    {h / 24} day{h > 24 ? 's' : ''}
                  </option>
                ))}
              </select>
              <button className={btn} disabled={busy} onClick={() => extend.mutate(hours)}>
                Extend expiry
              </button>
            </div>
          </>
        )}
        {me?.role === 'ADMIN' && (
          <button
            className={`${btnDanger} w-full`}
            disabled={busy}
            onClick={() => setAsking('cancel')}
          >
            Cancel agreement…
          </button>
        )}
        {err && (
          <p role="alert" className="text-sm text-red-700">
            {err.message}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={asking === 'resend'}
        title="Send a new link?"
        body="The customer gets a fresh link by email. The old link stops working."
        confirmLabel="Send new link"
        onConfirm={() => resend.mutate()}
        onClose={() => setAsking(null)}
      />
      <ConfirmDialog
        open={asking === 'cancel'}
        danger
        title="Cancel this agreement?"
        body="The customer will no longer be able to sign. This cannot be undone."
        askReason="Reason (optional)"
        confirmLabel="Cancel agreement"
        onConfirm={(reason) => cancel.mutate(reason || undefined)}
        onClose={() => setAsking(null)}
      />
    </Card>
  );
}

function SatisfactionLetters({ a }: { a: AgreementDetail }) {
  const [open, setOpen] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);
  if (a.documentType === 'SATISFACTION_LETTER' || a.status !== 'SIGNED' || a.purgedAt) return null;
  const letters = a.followUpLetters ?? [];

  return (
    <Card title="Customer satisfaction letter">
      <div className="space-y-3">
        <p className="text-[13px] leading-relaxed text-slate-600">
          After completing the customer&apos;s casework, send them the Customer Satisfaction &amp;
          Assistance Confirmation Letter to review, record a confirmation video, and sign.
        </p>

        {letters.length > 0 && (
          <ul className="space-y-2">
            {letters.map((l) => (
              <li
                key={l.id}
                className="flex items-center justify-between gap-2 rounded-[10px] border border-slate-200 p-3 text-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={l.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {l.signedAt
                      ? `Signed ${istShort(l.signedAt)}`
                      : `Sent ${istShort(l.createdAt)}`}
                  </p>
                </div>
                <Link to={`/agreements/${l.id}`} className={`${btn} shrink-0 px-3 py-1.5 text-xs no-underline`}>
                  View
                </Link>
              </li>
            ))}
          </ul>
        )}

        {sentId && (
          <p role="status" className="rounded-[10px] bg-green-50 p-3 text-xs text-green-800">
            Satisfaction letter created and emailed.{' '}
            <Link to={`/agreements/${sentId}`} className="font-semibold underline">
              Open letter
            </Link>
          </p>
        )}

        <button type="button" className={`${btnPrimary} h-10 w-full`} onClick={() => setOpen(true)}>
          <Icon name="send" size={17} />
          {letters.length > 0 ? 'Send another satisfaction letter' : 'Send satisfaction letter'}
        </button>
      </div>

      <SendSatisfactionLetterDialog
        agreement={a}
        open={open}
        onClose={() => setOpen(false)}
        onSent={(id) => {
          setSentId(id);
          setOpen(false);
        }}
      />
    </Card>
  );
}

function SendSatisfactionLetterDialog({
  agreement,
  open,
  onClose,
  onSent,
}: {
  agreement: AgreementDetail;
  open: boolean;
  onClose: () => void;
  onSent: (id: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const templates = useTemplates('SATISFACTION_LETTER');
  const send = useCreateSatisfactionLetter(agreement.id);
  const [email, setEmail] = useState(agreement.customerEmail ?? '');
  const [passportNumber, setPassportNumber] = useState('');
  const [place, setPlace] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setEmail(agreement.customerEmail ?? '');
      setPassportNumber('');
      setPlace('');
      setNotes('');
      setError('');
      setTemplateId('');
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, agreement.customerEmail]);

  const activeTemplateId = templateId || templates.data?.[0]?.id || '';

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="sat-dialog-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/45"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const trimmedEmail = email.trim();
          if (!trimmedEmail || !trimmedEmail.includes('@')) {
            setError('Enter a valid email address.');
            return;
          }
          setError('');
          send.mutate(
            {
              customerEmail: trimmedEmail,
              passportNumber: passportNumber.trim() || undefined,
              place: place.trim() || undefined,
              templateId: activeTemplateId || undefined,
              notes: notes.trim() || undefined,
            },
            {
              onSuccess: (created) => onSent(created.id),
              onError: (err) => setError((err as Error).message),
            },
          );
        }}
      >
        <div className="space-y-4 px-6 pt-6">
          <div className="space-y-1">
            <h2 id="sat-dialog-title" className="text-lg font-bold">
              Send Customer Satisfaction Letter
            </h2>
            <p className="text-sm text-slate-600">
              For <strong>{agreement.customerName}</strong> ({agreement.customerPhone}) ·{' '}
              {formatPackageLabel(agreement.packageType, agreement.customService)} ·{' '}
              {agreement.destination}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sat-email" className={label}>
              Customer email
            </label>
            <input
              id="sat-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
            />
            <p className="text-xs text-slate-500">The signing link is sent to this address.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="sat-passport" className={label}>
                Passport / ID Number{' '}
                <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="sat-passport"
                value={passportNumber}
                onChange={(e) => setPassportNumber(e.target.value)}
                placeholder="e.g. Z1234567"
                className={input}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sat-place" className={label}>
                Place <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                id="sat-place"
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder="e.g. Mumbai"
                className={input}
              />
            </div>
          </div>

          {templates.data && templates.data.length > 0 && (
            <div className="space-y-1.5">
              <label htmlFor="sat-template" className={label}>
                Letter template
              </label>
              <select
                id="sat-template"
                value={activeTemplateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className={input}
              >
                {templates.data.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (v{t.version})
                  </option>
                ))}
              </select>
            </div>
          )}

          {templates.data && templates.data.length === 0 && (
            <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
              No active Customer Satisfaction Letter template found. Ask an admin to run the seed
              or add one under Templates.
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="sat-notes" className={label}>
              Notes <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              id="sat-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={input}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            className={btn}
            disabled={send.isPending}
            onClick={() => ref.current?.close()}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={btnPrimary}
            disabled={send.isPending || templates.isLoading || templates.data?.length === 0}
          >
            <Icon name="send" size={16} />
            {send.isPending ? 'Creating and sending…' : 'Send letter link'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Evidence({ a }: { a: AgreementDetail }) {
  const { verify } = useAgreementActions(a.id);
  const v = verify.data;
  return (
    <Card title="Evidence integrity">
      <div className="space-y-3.5">
        {v && (
          <div
            role="status"
            className={`flex gap-3 rounded-[10px] p-3.5 ${v.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}
          >
            <Icon name={v.ok ? 'shield' : 'alert'} size={22} />
            <span>
              <span className="block font-bold">
                {v.ok
                  ? `All ${v.checks.length} checks passed`
                  : `Integrity check FAILED (${v.checks.filter((c) => !c.ok).length} of ${v.checks.length})`}
              </span>
              <span className="block text-xs">Checked {ist(v.checkedAt)}</span>
            </span>
          </div>
        )}
        {v && (
          <ul className="space-y-2.5">
            {v.checks.map((c) => (
              <li key={c.name} className="flex gap-2.5 text-[13px]">
                <span className={c.ok ? 'text-green-600' : 'text-red-600'}>
                  <Icon name={c.ok ? 'check' : 'alert'} size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">
                    {c.name}
                    <span className="sr-only">{c.ok ? ': passed' : ': failed'}</span>
                  </span>
                  <span className="block font-mono text-[11px] break-all text-slate-500">
                    {c.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {!v && (
          <p className="text-sm text-slate-600">
            Re-hashes the PDFs and video and walks the audit chain to prove nothing was changed.
          </p>
        )}
        <button
          className={`${btn} h-10 w-full`}
          disabled={verify.isPending}
          onClick={() => verify.mutate()}
        >
          {verify.isPending ? 'Checking…' : v ? 'Run check again' : 'Verify integrity'}
        </button>
        {verify.isError && (
          <p role="alert" className="text-sm text-red-700">
            {verify.error.message}
          </p>
        )}
      </div>
    </Card>
  );
}

/** Admin-only: erase personal data, e.g. for a customer's deletion request. */
function Purge({ a }: { a: AgreementDetail }) {
  const { data: me } = useMe();
  const purge = usePurge();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const closed = a.status === 'SIGNED' || a.status === 'EXPIRED' || a.status === 'CANCELLED';
  if (me?.role !== 'ADMIN' || a.purgedAt || !closed) return null;
  return (
    <section className="space-y-3 rounded-[14px] border border-red-200 bg-white p-5">
      <h2 className="text-base font-bold text-red-800">Danger zone</h2>
      <div className="space-y-1">
        <p className="font-semibold">Delete personal data</p>
        <p className="text-[13px] leading-relaxed text-slate-600">
          For a deletion request or after the retention period. Removes PDFs, video, audit trail and
          customer details. This cannot be undone.
        </p>
      </div>
      <button
        className={`${btnDanger} h-10 w-full`}
        disabled={purge.isPending}
        onClick={() => setAsking(true)}
      >
        Purge personal data…
      </button>
      {purge.error && (
        <p role="alert" className="text-sm text-red-700">
          {purge.error.message}
        </p>
      )}
      <ConfirmDialog
        open={asking}
        danger
        title={`Purge ${a.customerName}'s data?`}
        body="Deletes the PDFs, video, audit trail and customer details. A record that the purge happened is kept in the access log."
        expect={a.id}
        confirmLabel="Purge permanently"
        onConfirm={(typed) =>
          purge.mutate({ id: a.id, confirmId: typed }, { onSuccess: () => navigate(0) })
        }
        onClose={() => setAsking(false)}
      />
    </section>
  );
}

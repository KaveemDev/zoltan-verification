import { formatPackageLabel, LEGAL_TEXT, type SigningDocument } from '../../shared/index';
import { useEffect, useState } from 'react';
import { copy, fill } from '../copy';
import { Card, Checkbox, ErrorText, PrimaryButton, SecondaryButton } from '../ui';
import { PdfViewer } from './PdfViewer';

export function ReadStep({
  doc,
  business,
  onDone,
  onReload,
}: {
  doc: SigningDocument;
  business: string;
  onDone: (v: { pagesViewed: number; totalPages: number; secondsOnPage: number }) => Promise<void>;
  onReload: () => void;
}) {
  const [progress, setProgress] = useState({ seen: 0, total: 0 });
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const allRead = progress.total > 0 && progress.seen >= progress.total;

  useEffect(() => {
    if (!fullScreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [fullScreen]);

  const isSatisfaction = doc.documentType === 'SATISFACTION_LETTER';
  const summaryLines = isSatisfaction ? copy.satisfactionRead.summary : copy.read.summary;
  const scrollHint = isSatisfaction ? copy.satisfactionRead.scrollHint : copy.read.scrollHint;
  const loadFailedText = isSatisfaction ? copy.satisfactionRead.loadFailed : copy.read.loadFailed;
  const consentLabel = isSatisfaction ? LEGAL_TEXT.satisfactionConsent : LEGAL_TEXT.agreementConsent;
  const vars = {
    business,
    package: formatPackageLabel(doc.packageType, doc.customService, 'sentence'),
    destination: doc.destination,
    currency: doc.currency,
    price: Number(doc.price).toLocaleString('en-IN', { minimumFractionDigits: 2 }),
  };

  async function next() {
    setBusy(true);
    setError('');
    try {
      await onDone({
        pagesViewed: progress.seen,
        totalPages: progress.total,
        secondsOnPage: Math.round((Date.now() - startedAt) / 1000),
      });
    } catch (e) {
      setError((e as Error).message || copy.common.genericError);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <h1 className="text-2xl font-semibold">
          {isSatisfaction ? copy.satisfactionRead.title : copy.read.title}
        </h1>
        <div className="rounded-xl bg-brand-50 p-4">
          <h2 className="mb-2 font-semibold">{copy.read.summaryTitle}</h2>
          <ul className="list-disc space-y-1 pl-5">
            {(isSatisfaction ? copy.satisfactionRead.summary : summaryLines).map((s) => (
              <li key={s}>{fill(s, vars)}</li>
            ))}
          </ul>
        </div>
      </Card>

      {loadFailed ? (
        <Card>
          <ErrorText>{loadFailedText}</ErrorText>
          <SecondaryButton onClick={onReload} className="w-full">
            {copy.common.tryAgain}
          </SecondaryButton>
        </Card>
      ) : (
        <div
          className={
            fullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-slate-100'
              : 'space-y-2'
          }
        >
          {fullScreen ? (
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
              <span className="text-sm font-medium text-slate-700">
                {allRead ? fill(copy.read.pagesSeen, progress) : scrollHint}
              </span>
              <button
                type="button"
                onClick={() => setFullScreen(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Exit full screen
              </button>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFullScreen(true)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Full screen
              </button>
            </div>
          )}
          <div className={fullScreen ? 'flex-1 overflow-y-auto px-3 py-4' : ''}>
            <div className={fullScreen ? 'mx-auto max-w-4xl' : ''}>
              <PdfViewer
                url={doc.pdfUrl}
                onProgress={(seen, total) => setProgress({ seen, total })}
                onError={() => setLoadFailed(true)}
              />
            </div>
          </div>
        </div>
      )}

      <div className="sticky bottom-0 space-y-3 bg-slate-50/95 py-3 backdrop-blur">
        <p className="text-center text-sm text-slate-600" aria-live="polite">
          {allRead ? fill(copy.read.pagesSeen, progress) : scrollHint}
        </p>
        <Checkbox id="agree-read" checked={agreed} onChange={setAgreed} disabled={!allRead}>
          {consentLabel}
        </Checkbox>
        <ErrorText>{error}</ErrorText>
        <PrimaryButton onClick={next} disabled={!allRead || !agreed || busy}>
          {copy.common.continue}
        </PrimaryButton>
      </div>
    </div>
  );
}

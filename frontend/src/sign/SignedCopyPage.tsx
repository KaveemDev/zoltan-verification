import { formatPackageLabel, type SignedCopyView } from '../shared/index';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { API_BASE } from '../lib/api';
import { copy } from './copy';
import { PdfViewer } from './steps/PdfViewer';
import { Card } from './ui';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function SignedCopyPage() {
  const token = useParams().token!;
  const [fullScreen, setFullScreen] = useState(false);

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

  const { data, isLoading, isError } = useQuery({
    queryKey: ['signed-copy', token],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/sign/copy/${encodeURIComponent(token)}`, {
        headers: {
          'X-Device-Info': JSON.stringify({
            screen: `${window.screen.width}x${window.screen.height}`,
            dpr: window.devicePixelRatio || 1,
            platform: navigator.platform,
            language: navigator.language,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        },
      });
      if (!res.ok) throw new Error('This link is not valid or has expired.');
      return (await res.json()) as SignedCopyView;
    },
    retry: false,
    staleTime: Infinity,
  });

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="border-t-4 border-brand-500 bg-white px-4 py-3 shadow-sm">
        <img
          src="/logo.png"
          alt={data?.businessName ?? 'Zoltan Visa'}
          className="mx-auto h-9 w-auto"
        />
      </header>
      <main className="mx-auto max-w-2xl px-4 py-5">
        {isLoading ? (
          <p className="p-6 text-center text-slate-600">{copy.common.loading}</p>
        ) : isError || !data ? (
          <Card>
            <h1 className="text-2xl font-semibold">Link unavailable</h1>
            <p className="text-lg text-slate-600">
              This signed agreement link is not valid or is no longer available.
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card>
              <h1 className="text-2xl font-semibold">
                {data.documentType === 'SATISFACTION_LETTER'
                  ? 'Your signed satisfaction letter'
                  : 'Your signed agreement'}
              </h1>
              <p className="text-slate-700">
                {data.customerName} · {formatPackageLabel(data.packageType, data.customService)} ·{' '}
                {data.destination}
              </p>
              <p className="text-sm text-slate-500">
                Signed on {fmtDate(data.signedAt)} ·{' '}
                {data.documentType === 'SATISFACTION_LETTER' ? 'Reference ID' : 'Agreement ID'}:{' '}
                <span className="font-mono">{data.agreementId}</span>
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <a
                  href={data.downloadUrl}
                  download
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-5 py-2.5 text-base font-semibold text-white no-underline hover:bg-brand-700"
                >
                  Download signed PDF
                </a>
                <button
                  type="button"
                  onClick={() => setFullScreen(true)}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Full screen
                </button>
              </div>
            </Card>

            <div
              className={
                fullScreen ? 'fixed inset-0 z-50 flex flex-col bg-slate-100' : undefined
              }
            >
              {fullScreen && (
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
                  <span className="text-sm font-semibold text-slate-800">Signed agreement</span>
                  <button
                    type="button"
                    onClick={() => setFullScreen(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Exit full screen
                  </button>
                </div>
              )}
              <div className={fullScreen ? 'flex-1 overflow-y-auto px-3 py-4' : ''}>
                <div className={fullScreen ? 'mx-auto max-w-4xl' : ''}>
                  <PdfViewer url={data.pdfUrl} onProgress={() => {}} onError={() => {}} />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

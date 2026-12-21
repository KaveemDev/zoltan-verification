import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { buildAgreementPdf } from '../../lib/agreementPdf';
import {
  extractHtmlFromPdf,
  fillSamplePlaceholders,
  normalizeTemplateHtml,
  PLACEHOLDER_INFO,
  stripHtmlForCheck,
} from '../../lib/pdfToHtml';
import { btn, Icon } from './ui';

export type EditorTab = 'visual' | 'preview' | 'html';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

interface PendingImport {
  fileName: string;
  html: string;
  pageCount: number;
  warnings: string[];
}

interface TemplateEditorProps {
  value: string;
  onChange: (html: string) => void;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  templateName: string;
  onSuggestName: (name: string) => void;
  fileInputRef?: RefObject<HTMLInputElement>;
}

const tbBtn =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs font-semibold text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 disabled:opacity-40';

function filenameToTitle(filename: string): string {
  return filename
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

/** Renders the real generated A4 PDF bytes onto <canvas> pages (CSP-safe: no blob iframe). */
function TemplatePdfPreview({
  html,
  title,
  showSamples,
  compact = false,
  debounceMs = 0,
  onToggleSamples,
}: {
  html: string;
  title: string;
  showSamples: boolean;
  compact?: boolean;
  debounceMs?: number;
  onToggleSamples?: (next: boolean) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [debouncedHtml, setDebouncedHtml] = useState(html);
  const [debouncedTitle, setDebouncedTitle] = useState(title);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);

  useEffect(() => {
    if (debounceMs <= 0) return;
    const timer = window.setTimeout(() => {
      setDebouncedHtml(html);
      setDebouncedTitle(title);
    }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [html, title, debounceMs]);

  const effectiveHtml = debounceMs > 0 ? debouncedHtml : html;
  const effectiveTitle = debounceMs > 0 ? debouncedTitle : title;
  const hasContent = stripHtmlForCheck(effectiveHtml).length > 0;
  const isWaitingForDebounce =
    debounceMs > 0 && (html !== debouncedHtml || title !== debouncedTitle);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !hasContent) return;

    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;

    (async () => {
      setStatus('loading');
      setErrorMsg(null);
      try {
        const renderedHtml = showSamples ? fillSamplePlaceholders(effectiveHtml) : effectiveHtml;
        const footerLabel = `Zoltan Visa · ${effectiveTitle.trim() || 'Template preview'} · PREVIEW`;
        const bytes = await buildAgreementPdf(renderedHtml, footerLabel);
        if (cancelled) return;
        setPdfBytes(bytes);

        const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
          import('pdfjs-dist/legacy/build/pdf.mjs'),
          import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
        ]);
        GlobalWorkerOptions.workerSrc = workerUrl;

        const loadingTask = getDocument({ data: bytes.slice() });
        task = loadingTask;
        const pdf = await loadingTask.promise;
        if (cancelled) return;

        setPageCount(pdf.numPages);
        const pad = compact ? 24 : 48;
        const maxWidth = compact ? 520 : 760;
        const availWidth = Math.max(240, Math.min((container.clientWidth || maxWidth) - pad, maxWidth));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvases: HTMLCanvasElement[] = [];

        for (let n = 1; n <= pdf.numPages && !cancelled; n++) {
          const page = await pdf.getPage(n);
          const unscaled = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (availWidth / unscaled.width) * dpr });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = `${availWidth}px`;
          canvas.style.maxWidth = '100%';
          canvas.className = 'mx-auto block rounded border border-slate-200 bg-white shadow-sm';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `Preview page ${n} of ${pdf.numPages}`);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, canvas, viewport }).promise;
          }
          canvases.push(canvas);
        }

        if (!cancelled) {
          container.replaceChildren(...canvases);
          setStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Could not generate PDF preview. Please check your formatting.',
          );
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (task) void task.destroy();
    };
  }, [effectiveHtml, effectiveTitle, showSamples, hasContent, compact]);

  const downloadPdf = () => {
    if (!pdfBytes) return;
    const blob = new Blob([pdfBytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title.trim() || 'template-preview').replace(/[^a-z0-9-_ ]+/gi, '_')}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!hasContent) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 text-center ${
          compact ? 'min-h-[24rem] py-10' : 'py-16'
        }`}
      >
        <p className="text-sm font-semibold text-slate-700">Live PDF preview</p>
        <p className="mt-1 max-w-xs text-xs text-slate-500">
          Start typing, edit an existing template, or upload a PDF — the exact A4 agreement preview
          appears here automatically (built in your browser, no server load).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span className="font-medium">
          {(status === 'loading' || isWaitingForDebounce) && 'Updating preview…'}
          {status === 'ready' &&
            !isWaitingForDebounce &&
            (compact
              ? `Live preview · ${pageCount} page${pageCount === 1 ? '' : 's'}`
              : `Showing ${pageCount} page${pageCount === 1 ? '' : 's'} — exact layout customers will sign (verification page added after signing).`)}
          {status === 'error' && !isWaitingForDebounce && 'Preview failed'}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {compact && onToggleSamples && (
            <label className="flex cursor-pointer items-center gap-1 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={showSamples}
                onChange={(e) => onToggleSamples(e.target.checked)}
                className="accent-brand-600"
              />
              Sample data
            </label>
          )}
          {status === 'ready' && pdfBytes && (
            <button type="button" className={`${btn} h-7 px-2.5 text-xs`} onClick={downloadPdf}>
              <Icon name="download" size={13} />
              Download PDF
            </button>
          )}
        </div>
      </div>
      {status === 'error' && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {errorMsg}
        </div>
      )}
      <div
        ref={containerRef}
        className={`space-y-3 rounded-xl bg-slate-200/70 ${
          compact ? 'max-h-[680px] overflow-y-auto p-3' : 'p-4 sm:p-6'
        } ${status === 'loading' || isWaitingForDebounce ? 'opacity-70 transition-opacity' : ''}`}
      />
    </div>
  );
}

export function TemplateEditor({
  value,
  onChange,
  tab,
  onTabChange,
  templateName,
  onSuggestName,
  fileInputRef: externalFileInputRef,
}: TemplateEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const htmlTextareaRef = useRef<HTMLTextAreaElement>(null);
  const internalFileInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = externalFileInputRef ?? internalFileInputRef;
  const savedRangeRef = useRef<Range | null>(null);
  const lastEmittedRef = useRef<string>(value);

  const [isDragging, setIsDragging] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<{
    message: string;
    warnings: string[];
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [inTable, setInTable] = useState(false);
  const [showSamples, setShowSamples] = useState(true);
  const [showLivePreview, setShowLivePreview] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024,
  );

  // Sync external `value` changes (e.g. "Edit this template", PDF import, HTML tab switch) into contentEditable.
  useEffect(() => {
    if (tab !== 'visual') return;
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current || el.innerHTML === '' && value !== '') {
      el.innerHTML = value;
      lastEmittedRef.current = value;
    }
  }, [value, tab]);

  // Also ensure the editor populates immediately when switching back to the Visual tab.
  const prevTabRef = useRef<EditorTab>(tab);
  useEffect(() => {
    if (prevTabRef.current !== 'visual' && tab === 'visual') {
      const el = editorRef.current;
      if (el) {
        el.innerHTML = value;
        lastEmittedRef.current = value;
      }
    }
    prevTabRef.current = tab;
  }, [tab, value]);

  const updateTableState = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) {
      setInTable(false);
      return;
    }
    const range = sel.getRangeAt(0);
    if (!editorRef.current.contains(range.commonAncestorContainer)) {
      setInTable(false);
      return;
    }
    savedRangeRef.current = range.cloneRange();
    let node: Node | null = range.startContainer;
    let found = false;
    while (node && node !== editorRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = (node as HTMLElement).tagName;
        if (tag === 'TD' || tag === 'TH' || tag === 'TABLE') {
          found = true;
          break;
        }
      }
      node = node.parentNode;
    }
    setInTable(found);
  }, []);

  useEffect(() => {
    const onSelectionChange = () => updateTableState();
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [updateTableState]);

  const emitFromEditor = useCallback(
    (normalize = false) => {
      const el = editorRef.current;
      if (!el) return;
      const raw = el.innerHTML;
      const next = normalize ? normalizeTemplateHtml(raw) : raw;
      if (normalize && next !== raw) {
        el.innerHTML = next;
      }
      lastEmittedRef.current = next;
      onChange(next);
    },
    [onChange],
  );

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };

  const runCmd = (command: string, cmdValue?: string) => {
    if (tab !== 'visual') return;
    restoreSelection();
    document.execCommand(command, false, cmdValue);
    emitFromEditor(false);
    updateTableState();
  };

  const insertHtmlAtCursor = (html: string) => {
    if (tab !== 'visual') return;
    restoreSelection();
    document.execCommand('insertHTML', false, html);
    emitFromEditor(false);
    updateTableState();
  };

  const insertPlaceholder = (key: string) => {
    const tag = `{{${key}}}`;
    if (tab === 'html') {
      const el = htmlTextareaRef.current;
      const start = el ? el.selectionStart : value.length;
      const end = el ? el.selectionEnd : value.length;
      const next = value.slice(0, start) + tag + value.slice(end);
      lastEmittedRef.current = next;
      onChange(next);
      requestAnimationFrame(() => {
        el?.focus();
        el?.setSelectionRange(start + tag.length, start + tag.length);
      });
      return;
    }
    if (tab === 'preview') {
      onTabChange('visual');
      requestAnimationFrame(() => insertHtmlAtCursor(tag));
      return;
    }
    insertHtmlAtCursor(tag);
  };

  const insertTable = () => {
    const tableHtml =
      '<table style="width: 100%; border-collapse: collapse; font-size: 10.5pt">' +
      '<tbody>' +
      '<tr><td style="padding: 4pt; border: 1px solid #ccc; width: 35%"><strong>Label</strong></td><td style="padding: 4pt; border: 1px solid #ccc">Details</td></tr>' +
      '<tr><td style="padding: 4pt; border: 1px solid #ccc; width: 35%"><strong>Label</strong></td><td style="padding: 4pt; border: 1px solid #ccc">Details</td></tr>' +
      '</tbody></table><p><br></p>';
    insertHtmlAtCursor(tableHtml);
  };

  const findActiveRow = (): HTMLTableRowElement | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return null;
    let node: Node | null = sel.getRangeAt(0).startContainer;
    while (node && node !== editorRef.current) {
      if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === 'TR') {
        return node as HTMLTableRowElement;
      }
      node = node.parentNode;
    }
    return null;
  };

  const addTableRow = () => {
    const row = findActiveRow();
    if (!row) return;
    const newRow = document.createElement('tr');
    const colCount = Math.max(1, row.cells.length);
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement('td');
      const sourceStyle = row.cells[i]?.getAttribute('style');
      td.setAttribute('style', sourceStyle || 'padding: 4pt; border: 1px solid #ccc');
      td.innerHTML = '&nbsp;';
      newRow.appendChild(td);
    }
    row.after(newRow);
    emitFromEditor(false);
  };

  const removeTableRow = () => {
    const row = findActiveRow();
    if (!row) return;
    const table = row.closest('table');
    if (table && table.rows.length <= 1) {
      table.remove();
    } else {
      row.remove();
    }
    emitFromEditor(false);
    updateTableState();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const htmlData = e.clipboardData.getData('text/html');
    if (!htmlData) return; // Plain text paste works natively and cleanly.
    e.preventDefault();
    const clean = normalizeTemplateHtml(htmlData);
    if (clean) {
      document.execCommand('insertHTML', false, clean);
      emitFromEditor(false);
    } else {
      const plain = e.clipboardData.getData('text/plain');
      document.execCommand('insertText', false, plain);
      emitFromEditor(false);
    }
  };

  const applyPdfImport = (imp: PendingImport, mode: 'replace' | 'append') => {
    const next =
      mode === 'append' && stripHtmlForCheck(value).length > 0
        ? `${value}\n\n${imp.html}`
        : imp.html;
    const normalized = normalizeTemplateHtml(next);
    lastEmittedRef.current = normalized;
    onChange(normalized);
    if (editorRef.current && tab === 'visual') {
      editorRef.current.innerHTML = normalized;
    }
    if (!templateName.trim()) {
      onSuggestName(filenameToTitle(imp.fileName));
    }
    onTabChange('visual');
    setImportNotice({
      message: `Imported ${imp.pageCount} page${imp.pageCount === 1 ? '' : 's'} from "${imp.fileName}". Review the text below and click any field button to add auto-filled details.`,
      warnings: imp.warnings,
    });
    setPendingImport(null);
  };

  const processPdfFile = async (file: File) => {
    setImportError(null);
    setImportNotice(null);
    setPendingImport(null);

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setImportError('Please choose a PDF file (.pdf).');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setImportError('PDF is too large. Please upload a file smaller than 10 MB.');
      return;
    }

    setExtracting(true);
    try {
      const res = await extractHtmlFromPdf(file);
      if (!res.html.trim()) {
        setImportError(
          res.warnings[0] ?? 'Could not find any readable text inside this PDF file.',
        );
        return;
      }

      const imp: PendingImport = {
        fileName: file.name,
        html: res.html,
        pageCount: res.pageCount,
        warnings: res.warnings,
      };
      if (stripHtmlForCheck(value).length > 0) {
        setPendingImport(imp);
      } else {
        applyPdfImport(imp, 'replace');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/password/i.test(msg)) {
        setImportError('This PDF is password-protected. Please remove the password and try again.');
      } else {
        setImportError(
          'Could not read this PDF file. Make sure it is a valid, uncorrupted PDF and try again.',
        );
      }
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleTabSwitch = (nextTab: EditorTab) => {
    if (nextTab === tab) return;
    if (tab === 'visual') {
      emitFromEditor(true);
    } else if (tab === 'html') {
      const cleaned = normalizeTemplateHtml(value);
      lastEmittedRef.current = cleaned;
      onChange(cleaned);
    }
    onTabChange(nextTab);
  };

  const handleBlockChange = (tag: string) => {
    if (!tag) return;
    runCmd('formatBlock', tag);
  };

  return (
    <div className="space-y-4">
      {/* Hidden PDF input shared by dropzone and optional header button */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void processPdfFile(f);
        }}
      />

      {/* PDF Import dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void processPdfFile(f);
        }}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-4 transition-colors ${
          isDragging
            ? 'border-brand-600 bg-brand-50/70'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-semibold text-slate-900">
            Have an existing PDF? Upload it to start
          </p>
          <p className="text-xs text-slate-600">
            Drop a PDF here or choose a file — we pull out the text, headings, lists, and tables so
            you can edit it visually without any coding.
          </p>
        </div>
        <button
          type="button"
          className={`${btn} shrink-0`}
          disabled={extracting}
          onClick={() => fileInputRef.current?.click()}
        >
          <Icon name="agreements" size={16} />
          {extracting ? 'Reading PDF…' : 'Upload PDF'}
        </button>
      </div>

      {/* Confirm replace vs append if editor already has text */}
      {pendingImport && (
        <div
          role="region"
          aria-label="Import PDF options"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50/60 p-3.5 text-sm"
        >
          <div className="space-y-0.5">
            <p className="font-semibold text-slate-900">
              Ready to import “{pendingImport.fileName}” ({pendingImport.pageCount} page
              {pendingImport.pageCount === 1 ? '' : 's'})
            </p>
            <p className="text-xs text-slate-600">
              You already have content in the editor. Should this replace it or be added at the end?
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700"
              onClick={() => applyPdfImport(pendingImport, 'replace')}
            >
              Replace current text
            </button>
            <button
              type="button"
              className={`${btn} h-8 px-3 text-xs`}
              onClick={() => applyPdfImport(pendingImport, 'append')}
            >
              Add to the end
            </button>
            <button
              type="button"
              className={`${btn} h-8 px-3 text-xs`}
              onClick={() => setPendingImport(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {importError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
        >
          <Icon name="alert" size={18} />
          <span>{importError}</span>
        </div>
      )}

      {importNotice && (
        <div
          role="status"
          className={`space-y-1.5 rounded-xl border p-3.5 text-sm ${
            importNotice.warnings.length
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-green-200 bg-green-50 text-green-800'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <Icon name={importNotice.warnings.length ? 'alert' : 'check'} size={18} />
              <span>{importNotice.message}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              className="text-xs font-semibold underline opacity-80 hover:opacity-100"
              onClick={() => setImportNotice(null)}
            >
              Dismiss
            </button>
          </div>
          {importNotice.warnings.map((w) => (
            <p key={w} className="pl-6 text-xs">
              {w}
            </p>
          ))}
        </div>
      )}

      {/* Auto-fill fields */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900" id="ph-label">
            Insert auto-fill field
          </span>
          <span className="text-xs text-slate-500">
            Click a field to insert it at your cursor — it fills in automatically for each customer.
          </span>
        </div>
        <div role="group" aria-labelledby="ph-label" className="flex flex-wrap gap-1.5">
          {PLACEHOLDER_INFO.map((p) => (
            <button
              key={p.key}
              type="button"
              title={`Inserts {{${p.key}}} (e.g. ${p.sample})`}
              onMouseDown={(e) => {
                // Keep focus & selection inside the visual editor before clicking.
                if (tab === 'visual') e.preventDefault();
              }}
              onClick={() => insertPlaceholder(p.key)}
              className="h-[30px] rounded-[7px] border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-brand-600 hover:bg-brand-50/40 hover:text-brand-700"
            >
              + {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode tabs + Editor area */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
          <div role="tablist" aria-label="Editor mode" className="flex gap-1">
            {(
              [
                ['visual', 'Visual editor'],
                ['preview', 'Full preview'],
                ['html', 'HTML (advanced)'],
              ] as const
            ).map(([id, text]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => handleTabSwitch(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === id
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {text}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {tab !== 'preview' && (
              <button
                type="button"
                aria-pressed={showLivePreview}
                onClick={() => setShowLivePreview((prev) => !prev)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                  showLivePreview
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon name="eye" size={14} />
                {showLivePreview ? 'Live preview: On' : 'Show live preview'}
              </button>
            )}
            {tab === 'preview' && (
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showSamples}
                  onChange={(e) => setShowSamples(e.target.checked)}
                  className="accent-brand-600"
                />
                Fill in sample customer details
              </label>
            )}
          </div>
        </div>

        {/* Visual Editor */}
        {tab === 'visual' && (
          <div>
            {/* Formatting toolbar */}
            <div
              role="toolbar"
              aria-label="Formatting options"
              onMouseDown={(e) => {
                // Prevent clicking toolbar buttons from collapsing the text selection (except <select>).
                if ((e.target as HTMLElement).tagName !== 'SELECT') {
                  e.preventDefault();
                }
              }}
              className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/70 px-2.5 py-2"
            >
              <select
                aria-label="Text style"
                defaultValue=""
                onChange={(e) => {
                  handleBlockChange(e.target.value);
                  e.target.value = '';
                }}
                className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800"
              >
                <option value="" disabled>
                  Text style
                </option>
                <option value="P">Normal text</option>
                <option value="H1">Main heading</option>
                <option value="H2">Section heading</option>
                <option value="H3">Sub-heading</option>
              </select>

              <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden="true" />

              <button
                type="button"
                className={`${tbBtn} font-bold`}
                title="Bold"
                aria-label="Bold"
                onClick={() => runCmd('bold')}
              >
                B
              </button>
              <button
                type="button"
                className={`${tbBtn} italic`}
                title="Italic"
                aria-label="Italic"
                onClick={() => runCmd('italic')}
              >
                I
              </button>
              <button
                type="button"
                className={`${tbBtn} underline`}
                title="Underline"
                aria-label="Underline"
                onClick={() => runCmd('underline')}
              >
                U
              </button>

              <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden="true" />

              <button
                type="button"
                className={tbBtn}
                title="Align left"
                aria-label="Align left"
                onClick={() => runCmd('justifyLeft')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 6h18M3 12h12M3 18h16" />
                </svg>
              </button>
              <button
                type="button"
                className={tbBtn}
                title="Align center"
                aria-label="Align center"
                onClick={() => runCmd('justifyCenter')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 6h18M6 12h12M4 18h16" />
                </svg>
              </button>
              <button
                type="button"
                className={tbBtn}
                title="Align right"
                aria-label="Align right"
                onClick={() => runCmd('justifyRight')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 6h18M9 12h12M5 18h16" />
                </svg>
              </button>

              <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden="true" />

              <button
                type="button"
                className={tbBtn}
                title="Numbered list"
                aria-label="Numbered list"
                onClick={() => runCmd('insertOrderedList')}
              >
                1. List
              </button>
              <button
                type="button"
                className={tbBtn}
                title="Bullet list"
                aria-label="Bullet list"
                onClick={() => runCmd('insertUnorderedList')}
              >
                • List
              </button>

              <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden="true" />

              <button
                type="button"
                className={tbBtn}
                title="Insert a 2-column table"
                onClick={insertTable}
              >
                + Table
              </button>
              {inTable && (
                <>
                  <button
                    type="button"
                    className={`${tbBtn} text-brand-700`}
                    title="Add a row below the current row"
                    onClick={addTableRow}
                  >
                    + Row
                  </button>
                  <button
                    type="button"
                    className={`${tbBtn} text-red-700`}
                    title="Remove the current row"
                    onClick={removeTableRow}
                  >
                    − Row
                  </button>
                </>
              )}

              <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden="true" />

              <button
                type="button"
                className={tbBtn}
                title="Undo"
                aria-label="Undo"
                onClick={() => runCmd('undo')}
              >
                Undo
              </button>
              <button
                type="button"
                className={tbBtn}
                title="Redo"
                aria-label="Redo"
                onClick={() => runCmd('redo')}
              >
                Redo
              </button>
              <button
                type="button"
                className={tbBtn}
                title="Remove formatting"
                aria-label="Clear formatting"
                onClick={() => runCmd('removeFormat')}
              >
                Clear
              </button>
            </div>

            {/* Editable document surface + optional live side-by-side preview */}
            <div
              className={`bg-slate-100/80 p-3 sm:p-4 ${
                showLivePreview ? 'grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start' : ''
              }`}
            >
              <div
                ref={editorRef}
                role="textbox"
                aria-multiline="true"
                aria-label="Template content"
                contentEditable
                suppressContentEditableWarning
                data-placeholder="Upload a PDF above, click 'Edit' on an existing template, or start typing your agreement here…"
                onInput={() => emitFromEditor(false)}
                onBlur={() => emitFromEditor(true)}
                onPaste={handlePaste}
                onKeyUp={updateTableState}
                onMouseUp={updateTableState}
                className={`tpl-visual-editor w-full rounded-lg border border-slate-200 bg-white shadow-xs focus:border-brand-600 focus:outline-none ${
                  showLivePreview
                    ? 'max-h-[710px] overflow-y-auto px-5 py-6 sm:px-7'
                    : 'mx-auto max-w-[780px] px-6 py-7 sm:px-10 sm:py-8'
                }`}
              />
              {showLivePreview && (
                <aside aria-label="Live agreement PDF preview" className="min-w-0 lg:sticky lg:top-4">
                  <TemplatePdfPreview
                    html={value}
                    title={templateName}
                    showSamples={showSamples}
                    compact
                    debounceMs={600}
                    onToggleSamples={setShowSamples}
                  />
                </aside>
              )}
            </div>
          </div>
        )}

        {/* PDF Preview (full width) */}
        {tab === 'preview' && (
          <div className="p-4">
            <TemplatePdfPreview html={value} title={templateName} showSamples={showSamples} />
          </div>
        )}

        {/* Advanced HTML Tab */}
        {tab === 'html' && (
          <div
            className={`p-4 ${
              showLivePreview ? 'grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start' : 'space-y-2'
            }`}
          >
            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                For advanced users only. Changes made here sync directly with the Visual editor and
                PDF preview.
              </p>
              <textarea
                ref={htmlTextareaRef}
                aria-label="Body (HTML)"
                value={value}
                onChange={(e) => {
                  lastEmittedRef.current = e.target.value;
                  onChange(e.target.value);
                }}
                rows={showLivePreview ? 26 : 18}
                className="w-full rounded-[10px] border border-slate-300 bg-white px-3 py-2.5 font-mono text-[13px] leading-relaxed focus:border-brand-600 focus:outline-none"
              />
            </div>
            {showLivePreview && (
              <aside aria-label="Live agreement PDF preview" className="min-w-0 lg:sticky lg:top-4">
                <TemplatePdfPreview
                  html={value}
                  title={templateName}
                  showSamples={showSamples}
                  compact
                  debounceMs={600}
                  onToggleSamples={setShowSamples}
                />
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

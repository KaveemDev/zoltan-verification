import type { CreateTemplateResult, DocumentType } from '../../shared/index';
import { useRef, useState } from 'react';
import { getTemplate, useAllTemplates, useTemplateMutations } from '../../lib/admin';
import { normalizeTemplateHtml, stripHtmlForCheck } from '../../lib/pdfToHtml';
import { TemplateEditor, type EditorTab } from './TemplateEditor';
import { btn, btnPrimary, Err, Icon, input, ist, label, Page, Panel, td, th } from './ui';

export function TemplatesPage() {
  const { data: templates, isLoading, error } = useAllTemplates();
  const { create, setActive } = useTemplateMutations();
  const [name, setName] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('AGREEMENT');
  const [bodyHtml, setBodyHtml] = useState('');
  const [tab, setTab] = useState<EditorTab>('visual');
  const [result, setResult] = useState<CreateTemplateResult | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [editingFrom, setEditingFrom] = useState<{ name: string; version: number } | null>(null);

  const editorSectionRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const current = templates?.find((t) => t.active && t.name === name.trim());
  const hasContent = stripHtmlForCheck(bodyHtml).length > 0;

  const scrollToEditor = () => {
    editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const loadTemplate = async (id: string, nextTab: EditorTab) => {
    try {
      setLoadError(null);
      const t = await getTemplate(id);
      setName(t.name);
      setDocumentType(t.documentType ?? 'AGREEMENT');
      setBodyHtml(normalizeTemplateHtml(t.bodyHtml ?? ''));
      setEditingFrom({ name: t.name, version: t.version });
      setTab(nextTab);
      setResult(null);
      scrollToEditor();
    } catch (e) {
      setLoadError(e as Error);
    }
  };

  const startUploadPdf = () => {
    scrollToEditor();
    fileInputRef.current?.click();
  };

  const startBlank = () => {
    setName('');
    setDocumentType('AGREEMENT');
    setBodyHtml('');
    setEditingFrom(null);
    setResult(null);
    setLoadError(null);
    setTab('visual');
    scrollToEditor();
  };

  return (
    <Page
      title="Agreement templates"
      description="Edit any template visually, preview the exact PDF, or upload an existing PDF to turn it into an editable template — no coding needed. Saving always adds a new version and keeps old agreements unchanged."
      actions={
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={startBlank}>
            <Icon name="plus" size={16} />
            Blank template
          </button>
          <button type="button" className={btnPrimary} onClick={startUploadPdf}>
            <Icon name="agreements" size={16} />
            Upload PDF
          </button>
        </div>
      }
    >
      <Panel>
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Type</th>
              <th className={th}>Version</th>
              <th className={th}>Status</th>
              <th className={th}>Created</th>
              <th className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td className={td} colSpan={6}>
                  Loading…
                </td>
              </tr>
            )}
            {templates?.map((t) => (
              <tr key={t.id} className={t.active ? '' : 'text-slate-400'}>
                <td className={`${td} font-semibold`}>{t.name}</td>
                <td className={td}>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      t.documentType === 'SATISFACTION_LETTER'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {t.documentType === 'SATISFACTION_LETTER' ? 'Satisfaction letter' : 'Agreement'}
                  </span>
                </td>
                <td className={td}>v{t.version}</td>
                <td className={td}>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${t.active ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {t.active ? 'In use' : 'Retired'}
                  </span>
                </td>
                <td className={`${td} text-slate-600`}>{ist(t.createdAt)}</td>
                <td className={`${td} space-x-2 text-right whitespace-nowrap`}>
                  <button
                    type="button"
                    className={btn}
                    onClick={() => void loadTemplate(t.id, 'preview')}
                  >
                    <Icon name="eye" size={15} />
                    Preview PDF
                  </button>
                  <button
                    type="button"
                    className={btn}
                    onClick={() => void loadTemplate(t.id, 'visual')}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={btn}
                    disabled={setActive.isPending}
                    onClick={() => setActive.mutate({ id: t.id, active: !t.active })}
                  >
                    {t.active ? 'Retire' : 'Use again'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      <Err error={error ?? setActive.error ?? loadError} />

      <form
        ref={editorSectionRef}
        className="scroll-mt-6 rounded-[14px] border border-slate-200 bg-white"
        onSubmit={(e) => {
          e.preventDefault();
          const cleaned = normalizeTemplateHtml(bodyHtml);
          setBodyHtml(cleaned);
          create.mutate({ name: name.trim(), documentType, bodyHtml: cleaned }, { onSuccess: setResult });
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-[17px] font-bold">
              {editingFrom
                ? `Editing ${editingFrom.name} (from v${editingFrom.version})`
                : 'Create or edit a template'}
            </h2>
            <p className="text-xs text-slate-500">
              {editingFrom
                ? 'Saving creates a new version — past agreements keep the exact version they were signed with.'
                : 'Upload an existing PDF or type directly below.'}
            </p>
          </div>
          {editingFrom && (
            <button type="button" className={`${btn} h-8 px-3 text-xs`} onClick={startBlank}>
              Start new template
            </button>
          )}
        </div>
        <div className="space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="tpl-name" className={label}>
                Template name{' '}
                <span className="font-normal text-slate-500">(same name = new version)</span>
              </label>
              <input
                id="tpl-name"
                value={name}
                placeholder="e.g. Visa Assistance Agreement"
                onChange={(e) => setName(e.target.value)}
                className={input}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="tpl-type" className={label}>
                Document type
              </label>
              <select
                id="tpl-type"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value as DocumentType)}
                className={input}
              >
                <option value="AGREEMENT">Visa / Travel Agreement</option>
                <option value="SATISFACTION_LETTER">Customer Satisfaction Letter</option>
              </select>
            </div>
          </div>

          <TemplateEditor
            value={bodyHtml}
            onChange={setBodyHtml}
            tab={tab}
            onTabChange={setTab}
            templateName={name}
            onSuggestName={(suggested) => setName((prev) => prev || suggested)}
            fileInputRef={fileInputRef}
          />

          <Err error={create.error} />
          {result && (
            <div
              role="status"
              className={`flex gap-3 rounded-[10px] p-3.5 text-sm ${result.unknownPlaceholders.length ? 'bg-amber-50 text-amber-900' : 'bg-green-50 text-green-800'}`}
            >
              <Icon name={result.unknownPlaceholders.length ? 'alert' : 'check'} />
              <span>
                <span className="block font-semibold">
                  Saved {result.template.name} v{result.template.version}.
                </span>
                {result.unknownPlaceholders.length > 0 && (
                  <span className="block">
                    These placeholders won&apos;t be filled in:{' '}
                    <span className="font-mono">
                      {result.unknownPlaceholders.map((p) => `{{${p}}}`).join(', ')}
                    </span>
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-[14px] border-t border-slate-200 bg-slate-50/60 px-5 py-3.5">
          <span className="text-[13px] text-slate-600">
            {current ? (
              <>
                Saves as <strong className="text-slate-900">v{current.version + 1}</strong>. New
                agreements use it right away.
              </>
            ) : (
              'Saves as a new template, version 1.'
            )}
          </span>
          <button
            type="submit"
            className={`${btnPrimary} h-10`}
            disabled={create.isPending || name.trim().length < 3 || !hasContent}
          >
            {create.isPending ? 'Saving…' : current ? `Save as v${current.version + 1}` : 'Save template'}
          </button>
        </div>
      </form>
    </Page>
  );
}

import type { CreateTemplateResult } from '../../shared/index';
import { useRef, useState } from 'react';
import { getTemplate, useAllTemplates, useTemplateMutations } from '../../lib/admin';
import { btn, btnPrimary, Err, Icon, input, ist, label, Page, Panel, td, th } from './ui';

const PLACEHOLDERS = [
  'businessName',
  'customerName',
  'customerPhone',
  'customerEmail',
  'packageType',
  'destination',
  'price',
  'currency',
  'notes',
  'agreementId',
  'date',
];

export function TemplatesPage() {
  const { data: templates, isLoading, error } = useAllTemplates();
  const { create, setActive } = useTemplateMutations();
  const [name, setName] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [result, setResult] = useState<CreateTemplateResult | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const current = templates?.find((t) => t.active && t.name === name.trim());

  const editFrom = async (id: string) => {
    try {
      const t = await getTemplate(id);
      setName(t.name);
      setBodyHtml(t.bodyHtml ?? '');
      setResult(null);
      document.getElementById('tpl-name')?.focus();
    } catch (e) {
      setLoadError(e as Error);
    }
  };

  const insert = (p: string) => {
    const el = body.current;
    const tag = `{{${p}}}`;
    const [s, e] = el ? [el.selectionStart, el.selectionEnd] : [bodyHtml.length, bodyHtml.length];
    setBodyHtml(bodyHtml.slice(0, s) + tag + bodyHtml.slice(e));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(s + tag.length, s + tag.length);
    });
  };

  return (
    <Page
      title="Agreement templates"
      description="Saving never changes an existing template: it adds a new version and retires the previous one. Agreements always keep the exact version they were created from."
    >
      <Panel>
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr>
              <th className={th}>Name</th>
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
                <td className={td} colSpan={5}>
                  Loading…
                </td>
              </tr>
            )}
            {templates?.map((t) => (
              <tr key={t.id} className={t.active ? '' : 'text-slate-400'}>
                <td className={`${td} font-semibold`}>{t.name}</td>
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
                  <button className={btn} onClick={() => editFrom(t.id)}>
                    New version from this
                  </button>
                  <button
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
        className="rounded-[14px] border border-slate-200 bg-white"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ name, bodyHtml }, { onSuccess: setResult });
        }}
      >
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-[17px] font-bold">Save a template version</h2>
        </div>
        <div className="space-y-4 p-5">
          <div className="space-y-1.5">
            <label htmlFor="tpl-name" className={label}>
              Template name{' '}
              <span className="font-normal text-slate-500">(same name = new version)</span>
            </label>
            <input
              id="tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={input}
            />
          </div>
          <div className="space-y-2">
            <span className={label} id="ph-label">
              Insert a placeholder
            </span>
            <div role="group" aria-labelledby="ph-label" className="flex flex-wrap gap-1.5">
              {PLACEHOLDERS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => insert(p)}
                  className="h-[30px] rounded-[7px] border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-700 hover:border-brand-600 hover:text-brand-700"
                >
                  {`{{${p}}}`}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="tpl-body" className={label}>
              Body (HTML)
            </label>
            <textarea
              id="tpl-body"
              ref={body}
              value={bodyHtml}
              onChange={(e) => setBodyHtml(e.target.value)}
              rows={16}
              className={`${input} font-mono text-[13px] leading-relaxed`}
            />
          </div>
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
                    These placeholders won't be filled in:{' '}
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
            disabled={create.isPending || !name || !bodyHtml}
          >
            Save new version
          </button>
        </div>
      </form>
    </Page>
  );
}

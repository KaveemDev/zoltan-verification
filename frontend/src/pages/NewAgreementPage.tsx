import { zodResolver } from '@hookform/resolvers/zod';
import {
  createAgreementSchema,
  formatPackageLabel,
  PackageType,
  type CreateAgreement,
  type CreateAgreementInput,
} from '../shared/index';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { DEMO, demoToken } from '../demo';
import { useCreateAgreement, useTemplates } from '../lib/agreements';
import { btn, btnPrimary, Icon, input, label } from './admin/ui';

const PACKAGES: Record<PackageType, [string, string]> = {
  VISA: ['Visa', 'Application and documents'],
  TRAVEL: ['Travel', 'Flights, stay and insurance'],
  BOTH: ['Visa + Travel', 'Everything end to end'],
  OTHER: ['Other', 'Custom service'],
};
const FLOW: [string, string][] = [
  ['Opens the emailed link', 'On any phone or laptop'],
  ['Confirms with a one-time code', 'Sent by SMS and email'],
  ['Reads the agreement', 'The full PDF'],
  ['Records a short video', 'Says they agree, on camera'],
  ['Signs', 'You get the signed PDF here'],
];

function Field({
  id,
  label: text,
  hint,
  error,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-xs text-red-700">
          <Icon name="alert" size={14} />
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-slate-200 bg-white px-6 py-5">
      <fieldset className="min-w-0 space-y-4">
        <legend className="mb-4 flex items-center gap-2.5 font-heading text-base font-bold">
          <span className="flex size-[26px] items-center justify-center rounded-full bg-slate-900 text-[13px] text-white">
            {n}
          </span>
          {title}
        </legend>
        {children}
      </fieldset>
    </div>
  );
}

export function NewAgreementPage() {
  const navigate = useNavigate();
  const templates = useTemplates('AGREEMENT');
  const create = useCreateAgreement();
  const [demoLink, setDemoLink] = useState<string>();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<CreateAgreementInput, unknown, CreateAgreement>({
    resolver: zodResolver(createAgreementSchema),
    defaultValues: { currency: 'INR', packageType: 'VISA' },
  });
  const a11y = (k: keyof CreateAgreementInput) => ({
    id: k,
    'aria-invalid': !!errors[k],
    'aria-describedby': errors[k] ? `${k}-error` : undefined,
  });
  const v = useWatch({ control });
  const template = templates.data?.find((t) => t.id === v.templateId);
  const price = Number(v.price);

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="space-y-1">
        <Link
          to="/"
          className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-slate-600 no-underline hover:text-slate-900"
        >
          <Icon name="back" size={16} />
          Agreements
        </Link>
        <h1 className="text-[28px] font-bold">New agreement</h1>
        <p className="text-slate-600">
          Fill in the customer and package. We create the PDF and email them a private signing link.
        </p>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <form
          noValidate
          onSubmit={handleSubmit((v) =>
            create.mutate(v, {
              onSuccess: (a) =>
                DEMO
                  ? setDemoLink(
                      `${location.origin}/sign/${demoToken({ ...v, ...a, signedAt: null })}`,
                    )
                  : navigate('/'),
            }),
          )}
          className="space-y-5 xl:col-span-2"
        >
          <Step n={1} title="Customer">
            <Field
              id="customerName"
              label="Customer full name"
              hint="Exactly as on the passport. It appears in the agreement."
              error={errors.customerName?.message}
            >
              <input
                {...register('customerName')}
                {...a11y('customerName')}
                autoComplete="off"
                className={input}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="customerPhone"
                label="Mobile number"
                hint="With country code, e.g. +919876543210"
                error={errors.customerPhone?.message}
              >
                <input
                  {...register('customerPhone')}
                  {...a11y('customerPhone')}
                  type="tel"
                  inputMode="tel"
                  placeholder="+919876543210"
                  className={input}
                />
              </Field>
              <Field
                id="customerEmail"
                label="Email"
                hint="The signing link is sent here."
                error={errors.customerEmail?.message}
              >
                <input
                  {...register('customerEmail')}
                  {...a11y('customerEmail')}
                  type="email"
                  className={input}
                />
              </Field>
            </div>
          </Step>

          <Step n={2} title="Package">
            <div
              role="radiogroup"
              aria-label="Package type"
              className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
            >
              {PackageType.options.map((p) => (
                <label
                  key={p}
                  className="flex cursor-pointer flex-col gap-1 rounded-xl border border-slate-300 p-3.5 has-checked:border-2 has-checked:border-brand-600 has-checked:bg-brand-50/50"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <input
                      type="radio"
                      value={p}
                      {...register('packageType')}
                      className="accent-brand-600"
                    />
                    {PACKAGES[p][0]}
                  </span>
                  <span className="text-xs text-slate-500">{PACKAGES[p][1]}</span>
                </label>
              ))}
            </div>
            {v.packageType === 'OTHER' && (
              <Field
                id="customService"
                label="Service name"
                hint="e.g. Passport renewal, Attestation, Travel insurance"
                error={errors.customService?.message}
              >
                <input
                  {...register('customService')}
                  {...a11y('customService')}
                  placeholder="Enter the service name"
                  className={input}
                />
              </Field>
            )}
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
              <Field
                id="destination"
                label="Destination country"
                error={errors.destination?.message}
              >
                <input {...register('destination')} {...a11y('destination')} className={input} />
              </Field>
              <Field id="price" label="Package price" error={errors.price?.message}>
                <input
                  {...register('price')}
                  {...a11y('price')}
                  inputMode="decimal"
                  className={`${input} tabular-nums`}
                />
              </Field>
              <Field id="currency" label="Currency" error={errors.currency?.message}>
                <input
                  {...register('currency')}
                  {...a11y('currency')}
                  maxLength={3}
                  className={`${input} uppercase`}
                />
              </Field>
            </div>
            <Field id="templateId" label="Agreement template" error={errors.templateId?.message}>
              <select
                {...register('templateId')}
                {...a11y('templateId')}
                className={input}
                disabled={templates.isLoading}
              >
                <option value="">{templates.isLoading ? 'Loading…' : 'Choose a template'}</option>
                {templates.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (v{t.version})
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="notes"
              label={
                <>
                  Extra notes{' '}
                  <span className="font-normal text-slate-500">
                    (optional, printed in the agreement)
                  </span>
                </>
              }
              error={errors.notes?.message}
            >
              <textarea {...register('notes')} {...a11y('notes')} rows={3} className={input} />
            </Field>
          </Step>

          {demoLink && (
            <div
              role="status"
              className="rounded-xl border border-green-300 bg-green-50 p-4 text-sm"
            >
              <p className="font-medium">Demo: no email is sent. Open this test signing link:</p>
              <a href={demoLink} target="_blank" rel="noreferrer" className="break-all underline">
                {demoLink}
              </a>
            </div>
          )}
          {create.isError && (
            <p role="alert" className="text-sm text-red-700">
              {create.error.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2.5">
            <Link to="/" className={`${btn} h-11 no-underline`}>
              Cancel
            </Link>
            <button type="submit" disabled={create.isPending} className={`${btnPrimary} h-11 px-5`}>
              <Icon name="send" size={17} />
              {create.isPending ? 'Creating and sending…' : 'Create and email the link'}
            </button>
          </div>
        </form>

        <aside aria-label="Summary" className="space-y-4 xl:sticky xl:top-8">
          <section className="space-y-3.5 rounded-[14px] border border-slate-200 bg-white p-5">
            <h2 className="text-[15px] font-bold">Summary</h2>
            <dl className="space-y-2.5 text-sm">
              {(
                [
                  ['Customer', v.customerName || '—'],
                  [
                    'Package',
                    `${v.packageType ? formatPackageLabel(v.packageType as PackageType, v.customService) : '—'}${v.destination ? ` · ${v.destination}` : ''}`,
                  ],
                  ['Template', template ? `${template.name} v${template.version}` : '—'],
                ] as const
              ).map(([k, val]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="text-right font-semibold break-words">{val}</dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-slate-200 pt-2.5">
                <dt className="text-slate-500">Price</dt>
                <dd className="font-heading text-xl font-bold tabular-nums">
                  {Number.isFinite(price) && v.price
                    ? `${(v.currency || '').toUpperCase()} ${price.toLocaleString('en-IN')}`
                    : '—'}
                </dd>
              </div>
            </dl>
          </section>
          <section className="space-y-3.5 rounded-[14px] bg-slate-900 p-5 text-slate-200">
            <h2 className="text-[15px] font-bold text-white">What the customer does</h2>
            <ol className="space-y-3">
              {FLOW.map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full border border-slate-600 text-[11px] font-bold">
                    {i + 1}
                  </span>
                  <span>
                    <span className="block font-semibold text-white">{t}</span>
                    <span className="block text-xs text-slate-300">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </section>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '../shared/index';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation } from 'react-router';
import { useLogin, useMe } from '../auth/useAuth';
import { btnPrimary, Icon, input, label } from './admin/ui';

const POINTS = [
  'OTP-verified identity on every signature',
  'Video confirmation and a hash-chained audit trail',
  'One-click evidence bundle for any dispute',
];

export function LoginPage() {
  const { data: me } = useMe();
  const login = useLogin();
  const location = useLocation();
  const [show, setShow] = useState(false);
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const { register, handleSubmit, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  if (me) return <Navigate to={from} replace />;

  return (
    <div className="flex min-h-screen flex-col bg-white md:flex-row">
      <section className="flex flex-col justify-between gap-10 bg-slate-900 p-8 text-slate-200 md:w-1/2 md:p-12">
        <span className="flex w-fit items-center rounded-lg bg-white px-3 py-2">
          <img src="/logo.png" alt="Zoltan Visa" className="h-7 w-auto" />
        </span>
        <div className="max-w-md space-y-5">
          <p className="font-heading text-3xl leading-tight font-bold text-white md:text-4xl">
            Agreements your customers sign in minutes, with evidence that holds up.
          </p>
          <ul className="space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-2.5">
                <span className="text-brand-500">
                  <Icon name="check" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <span className="hidden text-xs text-slate-400 md:block">
          Staff only. Every sign-in and evidence view is logged.
        </span>
      </section>

      <main className="flex grow items-center justify-center px-6 py-12">
        <form
          onSubmit={handleSubmit((v) => login.mutate(v))}
          noValidate
          className="w-full max-w-sm space-y-5"
        >
          <div className="space-y-1.5">
            <h1 className="text-[26px] font-bold">Staff sign in</h1>
            <p className="text-slate-600">Use the email your admin added you with.</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="email" className={label}>
              Work email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              {...register('email')}
              aria-invalid={!!formState.errors.email}
              className={`${input} py-3`}
            />
            {formState.errors.email && (
              <p className="text-sm text-red-700">{formState.errors.email.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="password" className={label}>
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                {...register('password')}
                aria-invalid={!!formState.errors.password}
                className={`${input} py-3 pr-12`}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                aria-label={show ? 'Hide password' : 'Show password'}
                aria-pressed={show}
                className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-600"
              >
                <Icon name="eye" />
              </button>
            </div>
            {formState.errors.password && (
              <p className="text-sm text-red-700">{formState.errors.password.message}</p>
            )}
          </div>
          {login.isError && (
            <p role="alert" className="rounded-[10px] bg-red-50 p-3 text-sm text-red-800">
              {login.error.message}
            </p>
          )}
          <button
            type="submit"
            disabled={login.isPending}
            className={`${btnPrimary} h-12 w-full text-[15px]`}
          >
            {login.isPending ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="text-center text-[13px] text-slate-500">
            Forgot your password? Ask an admin to reset it.
          </p>
        </form>
      </main>
    </div>
  );
}

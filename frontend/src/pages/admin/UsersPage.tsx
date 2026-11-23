import { createUserSchema, type CreateUser, type UserView } from '../../shared/index';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMe } from '../../auth/useAuth';
import { useUserMutations, useUsers } from '../../lib/admin';
import {
  Avatar,
  btn,
  btnPrimary,
  ConfirmDialog,
  Err,
  input,
  ist,
  label,
  Page,
  Panel,
  td,
  th,
} from './ui';

const FIELDS = [
  ['name', 'Full name', 'text', 'off'],
  ['email', 'Work email', 'email', 'off'],
  ['password', 'Temporary password', 'password', 'new-password'],
] as const;
const ROLES = [
  ['STAFF', 'Staff', 'Create, send and follow agreements'],
  ['ADMIN', 'Admin', 'Everything, plus users, templates and purging'],
] as const;

export function UsersPage() {
  const { data: users, isLoading, error } = useUsers();
  const { data: me } = useMe();
  const { create, update } = useUserMutations();
  const [resetFor, setResetFor] = useState<UserView | null>(null);
  const form = useForm<CreateUser>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { role: 'STAFF' },
  });
  const e = form.formState.errors;

  return (
    <Page
      title="Staff users"
      description="Staff create and send agreements. Admins also manage users, templates and personal data."
    >
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(280px,1fr)]">
        <div className="space-y-3">
          <Panel>
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr>
                  <th className={th}>User</th>
                  <th className={th}>Role</th>
                  <th className={th}>Status</th>
                  <th className={th}>Added</th>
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
                {users?.map((u) => {
                  const self = u.id === me?.id;
                  return (
                    <tr key={u.id} className={u.active ? '' : 'text-slate-400'}>
                      <td className={td}>
                        <span className="flex items-center gap-3">
                          <Avatar name={u.name} />
                          <span className="flex min-w-0 flex-col">
                            <span className="font-semibold">
                              {u.name}
                              {self && <span className="font-normal text-slate-500"> (you)</span>}
                            </span>
                            <span className="text-xs text-slate-500">{u.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className={td}>
                        <label className="sr-only" htmlFor={`role-${u.id}`}>
                          Role for {u.name}
                        </label>
                        <select
                          id={`role-${u.id}`}
                          value={u.role}
                          disabled={self || update.isPending}
                          onChange={(ev) =>
                            update.mutate({ id: u.id, role: ev.target.value as UserView['role'] })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-medium"
                        >
                          <option value="STAFF">Staff</option>
                          <option value="ADMIN">Admin</option>
                        </select>
                      </td>
                      <td className={td}>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.active ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}
                        >
                          {u.active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className={`${td} whitespace-nowrap text-slate-600`}>
                        {ist(u.createdAt)}
                      </td>
                      <td className={`${td} space-x-2 text-right whitespace-nowrap`}>
                        <button
                          className={btn}
                          onClick={() => setResetFor(u)}
                          disabled={update.isPending}
                        >
                          Reset password
                        </button>
                        {!self && (
                          <button
                            className={btn}
                            disabled={update.isPending}
                            onClick={() => update.mutate({ id: u.id, active: !u.active })}
                          >
                            {u.active ? 'Deactivate' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
          <Err error={error ?? update.error} />
        </div>

        <form
          noValidate
          aria-labelledby="add-user"
          onSubmit={form.handleSubmit((v) =>
            create.mutate(v, { onSuccess: () => form.reset({ role: 'STAFF' }) }),
          )}
          className="space-y-4 rounded-[14px] border border-slate-200 bg-white p-5"
        >
          <h2 id="add-user" className="text-base font-bold">
            Add a user
          </h2>
          {FIELDS.map(([k, text, type, auto]) => (
            <div key={k} className="space-y-1.5">
              <label htmlFor={`new-${k}`} className={label}>
                {text}
              </label>
              <input
                id={`new-${k}`}
                type={type}
                autoComplete={auto}
                {...form.register(k)}
                aria-invalid={!!e[k]}
                className={input}
              />
              {e[k] ? (
                <p className="text-xs text-red-700">{e[k]?.message}</p>
              ) : (
                k === 'password' && (
                  <p className="text-xs text-slate-500">
                    At least 12 characters. Share it with them in person.
                  </p>
                )
              )}
            </div>
          ))}
          <fieldset className="space-y-2">
            <legend className={`${label} mb-2`}>Role</legend>
            {ROLES.map(([value, name, about]) => (
              <label
                key={value}
                className="flex cursor-pointer gap-2.5 rounded-[10px] border border-slate-300 p-3 has-checked:border-2 has-checked:border-brand-600 has-checked:bg-brand-50/50"
              >
                <input
                  type="radio"
                  value={value}
                  {...form.register('role')}
                  className="mt-0.5 accent-brand-600"
                />
                <span>
                  <span className="block font-semibold">{name}</span>
                  <span className="block text-xs text-slate-500">{about}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Err error={create.error} />
          <button type="submit" className={`${btnPrimary} h-11 w-full`} disabled={create.isPending}>
            Add user
          </button>
        </form>
      </div>
      <ConfirmDialog
        open={!!resetFor}
        title={`Reset password for ${resetFor?.name}`}
        body="They will need the new password the next time they sign in."
        askReason="New password (at least 12 characters)"
        confirmLabel="Set password"
        onConfirm={(password) =>
          resetFor && password && update.mutate({ id: resetFor.id, password })
        }
        onClose={() => setResetFor(null)}
      />
    </Page>
  );
}

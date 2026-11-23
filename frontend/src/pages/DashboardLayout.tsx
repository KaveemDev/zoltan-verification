import { NavLink, Outlet } from 'react-router';
import { useLogout, useMe } from '../auth/useAuth';
import { Avatar, Icon } from './admin/ui';

type Item = [to: string, label: string, icon: Parameters<typeof Icon>[0]['name']];

const WORKSPACE: Item[] = [
  ['/', 'Agreements', 'agreements'],
  ['/agreements/new', 'New agreement', 'plus'],
];
const ADMIN: Item[] = [
  ['/admin/users', 'Staff users', 'users'],
  ['/admin/templates', 'Templates', 'templates'],
  ['/admin/access-log', 'Access log', 'log'],
  ['/admin/retention', 'Retention', 'retention'],
];

const heading = 'px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase';

function Links({ items }: { items: Item[] }) {
  return items.map(([to, label, icon]) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/' || to === '/agreements/new'}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm ${
          isActive
            ? 'bg-brand-50 font-semibold text-brand-700'
            : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
        }`
      }
    >
      <Icon name={icon} />
      {label}
    </NavLink>
  ));
}

export function DashboardLayout() {
  const { data: me } = useMe();
  const logout = useLogout();
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] md:flex-row">
      <aside className="flex flex-col gap-5 border-b border-slate-200 bg-white px-3 py-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-b-0 md:py-5">
        <img src="/logo.png" alt="Zoltan Visa" className="h-7 w-auto self-start px-2" />
        <nav aria-label="Main" className="flex flex-wrap gap-0.5 md:flex-col md:flex-nowrap">
          <span className={`${heading} hidden md:block`}>Workspace</span>
          <Links items={WORKSPACE} />
          {me?.role === 'ADMIN' && (
            <>
              <span className={`${heading} hidden md:block md:pt-4`}>Admin</span>
              <Links items={ADMIN} />
            </>
          )}
        </nav>
        <div className="flex items-center gap-2.5 border-t border-slate-200 p-2.5 md:mt-auto">
          {me && <Avatar name={me.name} />}
          <div className="flex min-w-0 grow flex-col">
            <span className="truncate text-[13px] font-semibold">{me?.name}</span>
            <span className="text-xs text-slate-500">
              {me?.role === 'ADMIN' ? 'Admin' : 'Staff'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => logout.mutate()}
            aria-label="Sign out"
            title="Sign out"
            className="flex size-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>
      <main className="min-w-0 grow px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
        <Outlet />
      </main>
    </div>
  );
}

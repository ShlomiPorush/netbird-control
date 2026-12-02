import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sun, Moon, PanelLeftClose, PanelLeftOpen, LogOut, User2, Menu, Search, ChevronsUpDown, Check, Building2, X, Info } from 'lucide-react';
import { cn } from '@/lib/cn';
import { avatarColor } from '@/lib/str';
import { useTheme } from '@/contexts/ThemeContext';
import { useAppConfig } from '@/lib/queries';
import { switchAccount } from '@/lib/api';
import { useTenantFallback, useTenantSwitcher } from './tenant';
import { openGlobalSearch, useAccount, useSourceLink } from './shellState';

export function TopBar({ collapsed, onToggleCollapse, onOpenMobile }: { collapsed: boolean; onToggleCollapse: () => void; onOpenMobile: () => void }) {
  const { effective, toggle } = useTheme();
  const appName = useAppConfig().data?.appName || 'NetBird Control';
  const { tenant, targets } = useTenantFallback();

  return (
    <header className={cn(
      'sticky top-0 z-30 flex items-center h-14 px-4 border-b',
      tenant
        ? 'border-netbird/60 bg-orange-100 dark:bg-[#33190a]'
        : 'border-nb-gray-200 dark:border-nb-gray-900 bg-nb-gray-50 dark:bg-nb-gray-950',
    )}>
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onOpenMobile}
          title="Open menu"
          className="md:hidden flex items-center justify-center h-9 w-9 rounded-md text-nb-gray-600 hover:bg-nb-gray-200 dark:hover:bg-nb-gray-900 dark:text-nb-gray-300 transition-colors shrink-0"
        >
          <Menu size={20} />
        </button>
        <Link to="/" title="Home" className="flex items-center gap-2.5 min-w-0 rounded-md hover:opacity-80 transition-opacity">
          <img src="/favicon.svg" alt="" className="h-8 w-8 shrink-0" />
          <span className="min-w-0 font-semibold text-nb-gray-900 dark:text-nb-gray-50 truncate">{appName}</span>
        </Link>
        <button
          onClick={onToggleCollapse}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden md:flex ml-1 items-center justify-center h-8 w-8 rounded-md text-nb-gray-500 hover:bg-nb-gray-200 dark:hover:bg-nb-gray-900 dark:text-nb-gray-400 transition-colors shrink-0"
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        {tenant && <TenantChip name={targets.nameOf(tenant.id)} />}
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <button
          onClick={openGlobalSearch}
          title="Search (Ctrl/⌘ K)"
          className={cn(
            'flex items-center rounded-md text-nb-gray-500 transition-colors',
            'h-9 w-9 justify-center hover:bg-nb-gray-200 dark:hover:bg-nb-gray-900 dark:text-nb-gray-400',
            'sm:w-52 sm:justify-start sm:gap-2 sm:px-2.5 sm:border sm:border-nb-gray-200 sm:dark:border-nb-gray-800 sm:bg-nb-gray-100/60 sm:dark:bg-nb-gray-900/60 sm:hover:bg-nb-gray-200 sm:hover:text-nb-gray-700 sm:dark:hover:text-nb-gray-200',
          )}
        >
          <Search size={16} className="shrink-0" />
          <span className="hidden sm:inline text-sm">Search…</span>
          <span className="hidden md:inline-flex sm:ml-auto items-center h-[19px] rounded-sm border border-nb-gray-300 dark:border-nb-gray-700 px-1.5 text-[0.68rem] font-medium leading-none text-nb-gray-400 dark:text-nb-gray-500">⌘K</span>
        </button>
        <TenantSwitcher />
        <button
          onClick={toggle}
          title="Toggle theme"
          className="flex items-center justify-center h-9 w-9 rounded-md text-nb-gray-500 hover:bg-nb-gray-200 dark:hover:bg-nb-gray-900 dark:text-nb-gray-400 transition-colors"
        >
          {effective === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <AccountMenu />
      </div>
    </header>
  );
}

function TenantChip({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-1.5 ml-2 min-w-0 rounded-md bg-netbird text-white pl-2.5 pr-1 py-1 text-[0.8rem] font-medium">
      <Building2 size={13} className="shrink-0" />
      <span className="truncate max-w-[130px] sm:max-w-[260px]"><span className="hidden sm:inline">Managing Tenant: </span>{name}</span>
      <button type="button" onClick={() => switchAccount(null)} title="Exit Tenant"
        className="ml-0.5 flex items-center justify-center h-6 w-6 rounded-sm hover:bg-white/15 transition-colors shrink-0">
        <X size={13} />
      </button>
    </span>
  );
}

function TenantSwitcher() {
  const { show, msp, inTenant, targets, switchTo: switchAccountTo } = useTenantSwitcher();

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setSearch('');
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const q = search.toLowerCase().trim();
  const manageable = useMemo(
    () => targets.rows.filter((t) => !q || t.name.toLowerCase().includes(q) || t.domain.toLowerCase().includes(q)),
    [targets.rows, q],
  );

  if (!show) return null;

  const switchTo = (t: { id: string } | null) => {
    setOpen(false);
    switchAccountTo(t);
  };

  const current = inTenant
    ? { title: targets.nameOf(inTenant.id), sub: 'Tenant', msp: false }
    : { title: msp?.name || msp?.domain || 'MSP Account', sub: msp?.domain || '', msp: true };
  const initialOf = (s: string) => (s.trim()[0] || '?').toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} title="Switch account"
        className={cn('flex items-center gap-2 h-10 rounded-md border pl-1.5 pr-2 text-left transition-colors',
          'border-nb-gray-200 dark:border-nb-gray-800 bg-nb-gray-100/60 dark:bg-nb-gray-900/60 hover:bg-nb-gray-200 dark:hover:bg-nb-gray-900',
          open && 'ring-2 ring-netbird/40')}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-nb-gray-200 dark:border-nb-gray-800 bg-nb-gray-200/80 dark:bg-nb-gray-900 text-[0.85rem] font-semibold uppercase"
          style={{ color: avatarColor(current.title) }}>
          {initialOf(current.title)}
        </span>
        <span className="hidden sm:flex flex-col min-w-0 max-w-[150px] leading-tight">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[0.8rem] font-semibold text-nb-gray-800 dark:text-nb-gray-100">{current.title}</span>
            {current.msp && <span className="shrink-0 rounded-sm bg-netbird px-1 py-px text-[0.56rem] font-bold leading-tight text-white">MSP</span>}
          </span>
          {current.sub && <span className="truncate text-[0.68rem] text-nb-gray-500">{current.sub}</span>}
        </span>
        <ChevronsUpDown size={15} className="shrink-0 text-nb-gray-400" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-72 rounded-lg border border-nb-gray-200 dark:border-nb-gray-800 bg-white dark:bg-nb-gray-950 shadow-xl">
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-nb-gray-200 dark:border-nb-gray-800">
            <Search size={14} className="shrink-0 text-nb-gray-400" />
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or domain..."
              className="w-full bg-transparent text-sm text-nb-gray-800 dark:text-nb-gray-200 placeholder:text-nb-gray-400 outline-hidden" />
          </div>
          <div className="nb-scroll max-h-[300px] overflow-y-auto p-1.5 flex flex-col gap-0.5">
            <button type="button" onClick={() => switchTo(null)}
              className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-md text-left hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900 transition-colors">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-nb-gray-200 dark:border-nb-gray-800 bg-nb-gray-200/80 dark:bg-nb-gray-900 text-[0.82rem] font-semibold uppercase"
                style={{ color: avatarColor(msp?.name || msp?.domain || 'MSP') }}>
                {initialOf(msp?.name || msp?.domain || 'M')}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm text-nb-gray-800 dark:text-nb-gray-100">{msp?.name || msp?.domain || 'MSP Account'}</span>
                  <span className="shrink-0 rounded-sm bg-netbird px-1 py-px text-[0.56rem] font-bold leading-tight text-white">MSP</span>
                </span>
                {msp?.domain && <span className="block truncate text-[0.7rem] text-nb-gray-500">{msp.domain}</span>}
              </span>
              {!inTenant && <Check size={15} className="shrink-0 text-netbird" />}
            </button>
            {manageable.map((t) => (
              <button key={t.id} type="button" onClick={() => switchTo({ id: t.id })}
                className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-md text-left hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900 transition-colors">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] border border-nb-gray-200 dark:border-nb-gray-800 bg-nb-gray-200/80 dark:bg-nb-gray-900 text-[0.82rem] font-semibold uppercase"
                  style={{ color: avatarColor(t.name || t.domain) }}>
                  {initialOf(t.name || t.domain)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-nb-gray-800 dark:text-nb-gray-100">{t.name || t.domain}</span>
                  <span className="block truncate text-[0.7rem] text-nb-gray-500">{t.domain}</span>
                </span>
                {inTenant?.id === t.id && <Check size={15} className="shrink-0 text-netbird" />}
              </button>
            ))}
            {!manageable.length && (
              <div className="px-3 py-4 text-center text-xs text-nb-gray-500">{q ? 'No matching tenants.' : 'No active tenants yet.'}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AccountMenu() {
  const { signedIn, name, initial, email, profilePath, logoutHref } = useAccount();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const source = useSourceLink();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const itemCls = 'flex items-center gap-2.5 w-full px-3 py-2 rounded-md text-sm text-nb-gray-700 dark:text-nb-gray-200 hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900 transition-colors';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        title={name}
        className={cn('flex items-center justify-center h-9 w-9 rounded-full text-sm font-semibold transition-colors',
          'bg-nb-gray-200 dark:bg-nb-gray-800 text-nb-gray-700 dark:text-nb-gray-100',
          open && 'ring-2 ring-netbird/50')}
      >
        {initial}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-60 rounded-lg border border-nb-gray-200 dark:border-nb-gray-800 bg-white dark:bg-nb-gray-950 shadow-xl p-1.5">
          {signedIn && (
            <>
              <div className="px-3 py-2">
                <div className="text-sm font-medium text-nb-gray-900 dark:text-nb-gray-100 truncate">{name}</div>
                {email && <div className="text-[0.72rem] text-nb-gray-500 truncate">{email}</div>}
              </div>
              <div className="h-px bg-nb-gray-100 dark:bg-nb-gray-800 my-1" />
              {profilePath && (
                <Link to={profilePath} onClick={() => setOpen(false)} className={itemCls}>
                  <User2 size={15} className="text-nb-gray-400" /> Your profile
                </Link>
              )}
              <a href={logoutHref} className={itemCls}>
                <LogOut size={15} className="text-nb-gray-400" /> Log out
              </a>
            </>
          )}
          <Link to="/credits" onClick={() => setOpen(false)} className={itemCls}>
            <Info size={15} className="text-nb-gray-400" /> Credits
          </Link>
          {source && (
            <a href={source.href} target="_blank" rel="noreferrer" title={source.title}
              className="block px-3 pt-2 pb-1 text-[0.68rem] text-nb-gray-400 hover:text-nb-gray-600 dark:hover:text-nb-gray-300 transition-colors">
              v{source.version}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

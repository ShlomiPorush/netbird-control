import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useViewer } from '@/contexts/ViewerContext';
import { useVersion } from '@/lib/queries';
import { useScrollLock } from '@/lib/useScrollLock';

const COLLAPSED_KEY = 'nb_sidebar_collapsed';
const REPOSITORY_URL = 'https://github.com/ShlomiPorush/netbird-control';

function rememberCollapsed(collapsed: boolean): boolean {
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
    return true;
  } catch {
    return false;
  }
}

export function useSidebarCollapse() {
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem(COLLAPSED_KEY) === '1');
  const toggle = () => {
    setCollapsed((c) => {
      rememberCollapsed(!c);
      return !c;
    });
  };
  return { collapsed, toggle };
}

export function useMobileNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  useScrollLock(open);
  return {
    open,
    show: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen((o) => !o),
  };
}

export function openGlobalSearch() {
  window.dispatchEvent(new Event('app:search'));
}

export function useAccount() {
  const { viewer } = useViewer();
  const name = viewer.name || viewer.email || 'User';
  return {
    signedIn: !!viewer.authEnabled,
    id: viewer.user_id,
    name,
    initial: (name.trim()[0] || 'U').toUpperCase(),
    email: viewer.email,
    profilePath: viewer.user_id ? `/users/${encodeURIComponent(viewer.user_id)}` : undefined,
    logoutHref: '/logout',
  };
}

export function useSourceLink() {
  const version = useVersion().data;
  if (!version) return null;
  const exactSource = import.meta.env.VITE_SOURCE_URL;
  return {
    version,
    href: exactSource || REPOSITORY_URL,
    title: exactSource ? 'Source code of this version' : 'Source code',
  };
}
